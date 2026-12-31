#!/usr/bin/env node
// Entrypoint for the `bonsai` CLI: parses top-level flags (`--cwd`) and dispatches to subcommands.
// Zero external runtime dependencies.
import path from "node:path";

import { runPrReview } from "./commands/pr-review/pr-review";
import { runInstallHook } from "./commands/install-hook";
import { runCheckLinks } from "./commands/check-links";
import { runGateGuard } from "./commands/gate-guard";
import { runCheck, runSync } from "./commands/sync";
import { PKG_JSON } from "./_private/cli-package";

type CliArgs = {
  cwd?: string;
  _: string[];
};

const args = parseArgs(process.argv.slice(2));
const command = args._[0] ?? "help";
const projectRoot = path.resolve(args.cwd ?? process.cwd());

try {
  switch (command) {
    case "install-hook":
      runInstallHook(projectRoot);
      break;
    case "check-links":
      runCheckLinks(projectRoot);
      break;
    case "gate-guard":
      runGateGuard(args._.slice(1), args.cwd ? projectRoot : undefined);
      break;
    case "pr-review":
      // Always non-zero: as an automation precheck, this command opens the agent itself and the scheduler must skip its own.
      process.exitCode = 1;
      runPrReview({ projectRoot, argv: args._.slice(1) });
      break;
    case "--help":
    case "help":
    case "-h":
      printHelp();
      break;
    case "check":
      runCheck(projectRoot);
      break;
    case "sync":
      runSync(projectRoot);
      break;
    default:
      die(`Unknown command: ${command}\nRun "bonsai help" for usage.`);
  }
} catch (error) {
  die(error instanceof Error ? error.message : String(error));
}

function printHelp() {
  console.log(
    [
      `${PKG_JSON.name} v${PKG_JSON.version}`,
      "",
      "Usage: bonsai <command> [--cwd <dir>]",
      "",
      "Commands:",
      "  sync            Copy skills/hooks to .agents/ and engineering docs to docs/bonsai/",
      "  check           Verify .agents/ and docs/bonsai/ match the installed package version",
      "  check-links     Verify relative markdown links across the project resolve to existing files",
      "  install-hook    Install a git pre-commit hook that blocks hand-edits to synced kit files",
      "  gate-guard      Stop hook that runs lint and typecheck on dirty files",
      "  pr-review       Open an agent on your next pull request labeled ai-review (run it on a schedule)",
    ].join("\n"),
  );
}

function parseArgs(argv: string[]) {
  const parsed: CliArgs = { _: [] };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];

    if (!token) continue;

    if (token === "--cwd" && argv[i + 1]) {
      parsed.cwd = argv[i + 1];
      i += 1;
    } else if (token.startsWith("--cwd=")) {
      parsed.cwd = token.slice("--cwd=".length);
    } else {
      parsed._.push(token);
    }
  }

  return parsed;
}

function die(message: string): never {
  console.error(`bonsai: ${message}`);
  process.exit(1);
}
