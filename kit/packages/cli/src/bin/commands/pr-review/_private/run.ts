// Runs the external CLIs the review needs (never through a shell, so arguments need no quoting).
import { execFileSync } from "node:child_process";

export function run(args: { command: string; argv: string[]; cwd: string }) {
  return execFileSync(args.command, args.argv, {
    cwd: args.cwd,
    encoding: "utf8",
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

export function runGh(cwd: string, argv: string[]) {
  return run({ cwd, argv, command: "gh" });
}

export function runGit(cwd: string, argv: string[]) {
  return run({ cwd, argv, command: "git" });
}
