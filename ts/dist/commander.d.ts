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
import { Command } from 'commander';
import { UpgradeConfig } from './upgrade';
export interface UpgradeCommandConfig extends UpgradeConfig {
    currentVersion: string;
}
export declare function createUpgradeCommand(config: UpgradeCommandConfig): Command;
