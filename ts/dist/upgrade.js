"use strict";
/**
 * @hop/upgrade-ts — self-upgrade logic for hop family CLIs.
 *
 * Generic TypeScript/CommonJS implementation. Configure at call-site:
 *
 *   import { createUpgrader } from '@hop/upgrade-ts';
 *   const up = createUpgrader({ binary: 'xray', githubRepo: 'ideacrafterslabs/oss-xray-codes' });
 *   await up.notifyIfAvailable(currentVersion);
 *
 * Mirrors hop.top/upgrade (Go package) behaviour:
 *   - Version check via GitHub releases API or custom URL
 *   - XDG-compliant snooze + cache state (~/.local/state/<binary>/upgrade/)
 *   - Atomic binary self-replacement (download → tmp → rename)
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.snooze = snooze;
exports.isSnoozed = isSnoozed;
exports.checkForUpdate = checkForUpdate;
exports.isNewer = isNewer;
exports.replaceBinary = replaceBinary;
exports.notifyIfAvailable = notifyIfAvailable;
exports.runUpgradeCLI = runUpgradeCLI;
exports.generateUpgradePreamble = generateUpgradePreamble;
exports.createUpgrader = createUpgrader;
const fs_1 = __importDefault(require("fs"));
const os_1 = __importDefault(require("os"));
const path_1 = __importDefault(require("path"));
const fs_2 = require("fs");
const promises_1 = require("stream/promises");
const stream_1 = require("stream");
const CACHE_TTL_MS = 4 * 60 * 60 * 1000; // 4 h
const SNOOZE_MS = 24 * 60 * 60 * 1000; // 24 h
// ---------------------------------------------------------------------------
// State directory
// ---------------------------------------------------------------------------
function stateDir(binary) {
    const base = process.env.XDG_STATE_HOME
        || path_1.default.join(os_1.default.homedir(), '.local', 'state');
    return path_1.default.join(base, binary, 'upgrade');
}
function ensureStateDir(binary) {
    fs_1.default.mkdirSync(stateDir(binary), { recursive: true, mode: 0o700 });
}
// ---------------------------------------------------------------------------
// Snooze
// ---------------------------------------------------------------------------
function snooze(binary, durationMs = SNOOZE_MS) {
    ensureStateDir(binary);
    const until = Date.now() + durationMs;
    fs_1.default.writeFileSync(path_1.default.join(stateDir(binary), 'snooze.json'), JSON.stringify({ until }), { mode: 0o600 });
}
function isSnoozed(binary) {
    try {
        const raw = fs_1.default.readFileSync(path_1.default.join(stateDir(binary), 'snooze.json'), 'utf8');
        const { until } = JSON.parse(raw);
        return Date.now() < until;
    }
    catch {
        return false;
    }
}
// ---------------------------------------------------------------------------
// Cache
// ---------------------------------------------------------------------------
function saveCache(binary, result) {
    ensureStateDir(binary);
    fs_1.default.writeFileSync(path_1.default.join(stateDir(binary), 'cache.json'), JSON.stringify(result), { mode: 0o600 });
}
function loadCache(binary, current) {
    try {
        const raw = fs_1.default.readFileSync(path_1.default.join(stateDir(binary), 'cache.json'), 'utf8');
        const cached = JSON.parse(raw);
        if (cached.current === current && Date.now() - cached.checkedAt < CACHE_TTL_MS) {
            return cached;
        }
    }
    catch { /* miss */ }
    return null;
}
// ---------------------------------------------------------------------------
// Version check
// ---------------------------------------------------------------------------
async function checkForUpdate(binary, current, opts = {}) {
    const cached = loadCache(binary, current);
    if (cached)
        return cached;
    const url = opts.releaseUrl
        || `https://api.github.com/repos/${opts.githubRepo}/releases/latest`;
    const headers = opts.releaseUrl
        ? {}
        : { Accept: 'application/vnd.github.v3+json' };
    const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok)
        throw new Error(`upgrade: HTTP ${res.status}`);
    const data = await res.json();
    let latest, downloadUrl, notes;
    if (opts.releaseUrl) {
        const cr = data;
        latest = cr.version.replace(/^v/, '');
        downloadUrl = cr.url || '';
        notes = cr.notes || '';
    }
    else {
        const gr = data;
        latest = gr.tag_name.replace(/^v/, '');
        downloadUrl = selectAsset(gr.assets || []);
        notes = (gr.body || '').slice(0, 1000);
    }
    const result = {
        current: current.replace(/^v/, ''),
        latest,
        url: downloadUrl,
        notes,
        updateAvail: isNewer(current, latest),
        checkedAt: Date.now(),
    };
    saveCache(binary, result);
    return result;
}
function selectAsset(assets) {
    const plat = process.platform === 'darwin' ? 'darwin' : process.platform;
    const archAliases = {
        arm64: ['arm64', 'aarch64'],
        x64: ['amd64', 'x86_64'],
    };
    const archList = archAliases[process.arch] ?? [process.arch];
    for (const a of assets) {
        const name = a.name.toLowerCase();
        if (!name.includes(plat))
            continue;
        for (const arch of archList) {
            if (name.includes(arch))
                return a.browser_download_url;
        }
    }
    return assets.find(a => a.name.toLowerCase().includes(plat))?.browser_download_url ?? '';
}
// ---------------------------------------------------------------------------
// Semver comparison (mirrors Go package / semver 2.0.0 §11)
// ---------------------------------------------------------------------------
function parseSemver(s) {
    s = s.replace(/^v/, '');
    const buildIdx = s.indexOf('+');
    if (buildIdx >= 0)
        s = s.slice(0, buildIdx);
    let pre = '';
    const dashIdx = s.indexOf('-');
    if (dashIdx >= 0) {
        pre = s.slice(dashIdx + 1);
        s = s.slice(0, dashIdx);
    }
    const [major = 0, minor = 0, patch = 0] = s.split('.').map(Number);
    return { major, minor, patch, pre };
}
function comparePre(a, b) {
    if (!a && !b)
        return 0;
    if (!a)
        return 1; // release > pre-release
    if (!b)
        return -1;
    const ap = a.split('.'), bp = b.split('.');
    const n = Math.min(ap.length, bp.length);
    for (let i = 0; i < n; i++) {
        const ai = ap[i], bi = bp[i];
        const an = /^\d+$/.test(ai), bn = /^\d+$/.test(bi);
        if (an && bn) {
            const d = Number(ai) - Number(bi);
            if (d)
                return d;
        }
        else if (an)
            return -1;
        else if (bn)
            return 1;
        else if (ai < bi)
            return -1;
        else if (ai > bi)
            return 1;
    }
    return ap.length - bp.length;
}
function compareSemver(a, b) {
    if (a.major !== b.major)
        return a.major - b.major;
    if (a.minor !== b.minor)
        return a.minor - b.minor;
    if (a.patch !== b.patch)
        return a.patch - b.patch;
    return comparePre(a.pre, b.pre);
}
function isNewer(current, latest) {
    if (!current || !latest)
        return false;
    return compareSemver(parseSemver(latest), parseSemver(current)) > 0;
}
// ---------------------------------------------------------------------------
// Binary self-replacement
// ---------------------------------------------------------------------------
async function replaceBinary(downloadUrl) {
    if (!downloadUrl)
        throw new Error('upgrade: no download URL for this platform');
    const self = process.execPath;
    const tmp = path_1.default.join(path_1.default.dirname(self), `.upgrade-${process.pid}`);
    try {
        const res = await fetch(downloadUrl, { signal: AbortSignal.timeout(5 * 60_000) });
        if (!res.ok)
            throw new Error(`upgrade: download HTTP ${res.status}`);
        if (!res.body)
            throw new Error('upgrade: empty response body');
        await (0, promises_1.pipeline)(stream_1.Readable.fromWeb(res.body), (0, fs_2.createWriteStream)(tmp));
        fs_1.default.chmodSync(tmp, 0o755);
        fs_1.default.renameSync(tmp, self);
    }
    finally {
        try {
            fs_1.default.unlinkSync(tmp);
        }
        catch { /* already renamed */ }
    }
}
// ---------------------------------------------------------------------------
// CLI helpers
// ---------------------------------------------------------------------------
async function notifyIfAvailable(binary, current, opts = {}) {
    if (isSnoozed(binary))
        return;
    try {
        const r = await checkForUpdate(binary, current, opts);
        if (r.updateAvail) {
            process.stderr.write(`[${binary}] update available: ${r.current} → ${r.latest}  (run \`${binary} upgrade\` to install)\n`);
        }
    }
    catch { /* network errors are silent at startup */ }
}
async function runUpgradeCLI(binary, current, opts = {}) {
    const { auto = false, quiet = false, ...checkOpts } = opts;
    const r = await checkForUpdate(binary, current, checkOpts);
    if (!r.updateAvail) {
        if (!quiet)
            process.stdout.write(`${binary} is up to date (${r.current})\n`);
        return;
    }
    process.stdout.write(`Update available: ${r.current} → ${r.latest}\n`);
    if (r.notes)
        process.stdout.write(r.notes + '\n');
    if (auto) {
        process.stdout.write(`Installing ${binary} ${r.latest}…\n`);
        await replaceBinary(r.url);
        process.stdout.write(`Upgraded to ${r.latest}. Restart to use the new version.\n`);
        return;
    }
    process.stdout.write('Upgrade now? [y/N/snooze]: ');
    const ans = await readLine();
    if (ans === 'y' || ans === 'Y' || ans === 'yes') {
        process.stdout.write(`Installing ${binary} ${r.latest}…\n`);
        await replaceBinary(r.url);
        process.stdout.write(`Upgraded to ${r.latest}. Restart to use the new version.\n`);
    }
    else if (ans === 'snooze' || ans === 's') {
        snooze(binary);
        process.stdout.write('Snoozed for 24h.\n');
    }
    else {
        process.stdout.write('Skipped.\n');
    }
}
function readLine() {
    return new Promise(resolve => {
        let buf = '';
        process.stdin.setEncoding('utf8');
        process.stdin.resume();
        process.stdin.on('data', (chunk) => {
            buf += chunk;
            const nl = buf.indexOf('\n');
            if (nl >= 0) {
                process.stdin.pause();
                resolve(buf.slice(0, nl).trim());
            }
        });
    });
}
// ---------------------------------------------------------------------------
// Preamble generator (mirrors skill/preamble.go)
// ---------------------------------------------------------------------------
function generateUpgradePreamble(binary, snoozeLevel = 'once') {
    const cmd = `${binary} upgrade`;
    const lines = [
        `## Upgrade Preamble\n\n`,
        `Before running any task, ensure \`${binary}\` is up to date.\n\n`,
    ];
    if (snoozeLevel === 'never') {
        lines.push(`1. Run \`${cmd} --auto\` silently.\n`);
        lines.push('2. If upgraded, inform the user to restart before continuing.\n');
    }
    else if (snoozeLevel === 'once') {
        lines.push(`1. Run \`${cmd}\` — accept the upgrade if offered, snooze once if user declines.\n`);
        lines.push('2. Continue with the task regardless of upgrade outcome.\n');
    }
    else {
        lines.push(`1. Check: \`${cmd} --check\` and report if an update is available.\n`);
        lines.push('2. Do not install automatically; let the user decide.\n');
    }
    return lines.join('');
}
function createUpgrader(config) {
    const { binary, ...checkOpts } = config;
    return {
        isSnoozed: () => isSnoozed(binary),
        snooze: (durationMs) => snooze(binary, durationMs),
        checkForUpdate: (current) => checkForUpdate(binary, current, checkOpts),
        notifyIfAvailable: (current) => notifyIfAvailable(binary, current, checkOpts),
        runUpgradeCLI: (current, opts) => runUpgradeCLI(binary, current, { ...checkOpts, ...opts }),
        generatePreamble: (snoozeLevel) => generateUpgradePreamble(binary, snoozeLevel),
        replaceBinary,
        isNewer,
    };
}
