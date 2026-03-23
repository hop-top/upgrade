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
import { createUpgrader, UpgradeConfig, SnoozeLevel } from './upgrade';

export interface UpgradeCommandConfig extends UpgradeConfig {
  currentVersion: string;
}

export function createUpgradeCommand(config: UpgradeCommandConfig): Command {
  const { currentVersion, ...upgraderConfig } = config;
  const up = createUpgrader(upgraderConfig);
  const { binary } = upgraderConfig;

  const cmd = new Command('upgrade')
    .description(`Check for ${binary} updates and install if available`)
    .option('--auto', 'Install update without prompting')
    .option('--quiet', 'Suppress "already up to date" message')
    .option('--check', 'Check for update and exit 0 (up to date) or 1 (update available)')
    .action(async (opts: { auto?: boolean; quiet?: boolean; check?: boolean }) => {
      if (opts.check) {
        const r = await up.checkForUpdate(currentVersion);
        if (r.updateAvail) {
          process.stdout.write(`Update available: ${r.current} → ${r.latest}\n`);
          process.exit(1);
        } else {
          if (!opts.quiet) process.stdout.write(`${binary} is up to date (${r.current})\n`);
          process.exit(0);
        }
      }
      await up.runUpgradeCLI(currentVersion, { auto: opts.auto, quiet: opts.quiet });
    });

  cmd
    .command('preamble')
    .description('Print agent preamble instructing Claude to run upgrade before tasks')
    .option('--snooze <level>', 'Snooze behaviour: never, once, always', 'once')
    .action((opts: { snooze: string }) => {
      const level = opts.snooze as SnoozeLevel;
      process.stdout.write(up.generatePreamble(level));
    });

  return cmd;
}
