"use strict";
/**
 * Commander v11 integration for @hop/upgrade-ts.
 *
 * Usage in xray (or any Commander-based CLI):
 *
 *   import { createUpgradeCommand } from '@hop/upgrade-ts/commander';
 *   registerCoreCommands(program);
 *   program.addCommand(createUpgradeCommand({ binary: 'xray', githubRepo: '...', currentVersion }));
 *
 * The command exposes:
 *   xray upgrade           — interactive (prompt y/N/snooze)
 *   xray upgrade --auto    — non-interactive, install immediately
 *   xray upgrade --quiet   — suppress "already up to date" message
 *   xray upgrade --check   — check only, print result, exit 0/1
 *   xray upgrade preamble  — print agent preamble to stdout
 *   xray upgrade preamble --snooze never|once|always
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.createUpgradeCommand = createUpgradeCommand;
const commander_1 = require("commander");
const upgrade_1 = require("./upgrade");
function createUpgradeCommand(config) {
    const { currentVersion, ...upgraderConfig } = config;
    const up = (0, upgrade_1.createUpgrader)(upgraderConfig);
    const { binary } = upgraderConfig;
    const cmd = new commander_1.Command('upgrade')
        .description(`Check for ${binary} updates and install if available`)
        .option('--auto', 'Install update without prompting')
        .option('--quiet', 'Suppress "already up to date" message')
        .option('--check', 'Check for update and exit 0 (up to date) or 1 (update available)')
        .action(async (opts) => {
        if (opts.check) {
            const r = await up.checkForUpdate(currentVersion);
            if (r.updateAvail) {
                process.stdout.write(`Update available: ${r.current} → ${r.latest}\n`);
                process.exit(1);
            }
            else {
                if (!opts.quiet)
                    process.stdout.write(`${binary} is up to date (${r.current})\n`);
                process.exit(0);
            }
        }
        await up.runUpgradeCLI(currentVersion, { auto: opts.auto, quiet: opts.quiet });
    });
    cmd
        .command('preamble')
        .description('Print agent preamble instructing Claude to run upgrade before tasks')
        .option('--snooze <level>', 'Snooze behaviour: never, once, always', 'once')
        .action((opts) => {
        const level = opts.snooze;
        process.stdout.write(up.generatePreamble(level));
    });
    return cmd;
}
