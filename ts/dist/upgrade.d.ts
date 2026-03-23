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
export interface UpgradeConfig {
    binary: string;
    githubRepo?: string;
    releaseUrl?: string;
}
export interface UpdateResult {
    current: string;
    latest: string;
    url: string;
    notes: string;
    updateAvail: boolean;
    checkedAt: number;
}
export type SnoozeLevel = 'never' | 'once' | 'always';
export declare function snooze(binary: string, durationMs?: number): void;
export declare function isSnoozed(binary: string): boolean;
export declare function checkForUpdate(binary: string, current: string, opts?: {
    githubRepo?: string;
    releaseUrl?: string;
}): Promise<UpdateResult>;
export declare function isNewer(current: string, latest: string): boolean;
export declare function replaceBinary(downloadUrl: string): Promise<void>;
export declare function notifyIfAvailable(binary: string, current: string, opts?: {
    githubRepo?: string;
    releaseUrl?: string;
}): Promise<void>;
export declare function runUpgradeCLI(binary: string, current: string, opts?: {
    auto?: boolean;
    quiet?: boolean;
    githubRepo?: string;
    releaseUrl?: string;
}): Promise<void>;
export declare function generateUpgradePreamble(binary: string, snoozeLevel?: SnoozeLevel): string;
export interface Upgrader {
    isSnoozed(): boolean;
    snooze(durationMs?: number): void;
    checkForUpdate(current: string): Promise<UpdateResult>;
    notifyIfAvailable(current: string): Promise<void>;
    runUpgradeCLI(current: string, opts?: {
        auto?: boolean;
        quiet?: boolean;
    }): Promise<void>;
    generatePreamble(snoozeLevel?: SnoozeLevel): string;
    replaceBinary(downloadUrl: string): Promise<void>;
    isNewer(current: string, latest: string): boolean;
}
export declare function createUpgrader(config: UpgradeConfig): Upgrader;
