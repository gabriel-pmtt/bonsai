// `bonsai install-hook` command: installs a git pre-commit guard that blocks manual edits to synced kit files.
import { writeFileSync, readFileSync, existsSync, chmodSync, mkdirSync, statSync } from "node:fs";
import { execSync } from "node:child_process";
import path from "node:path";

/** Appends an idempotent pre-commit check for `.agents/` and `docs/bonsai/` into the repo's git hooks. */
export function runInstallHook(projectRoot: string) {
  const hooksDir = resolveHooksDir(projectRoot);
  const hookPath = path.join(hooksDir, "pre-commit");
  const marker = "# bonsai-guard";
  const snippet = [
    "",
    marker,
    'if git diff --cached --name-only | grep -Eq "^(\\.agents/|docs/bonsai/)"; then',
    "  pnpm exec bonsai check || exit 1",
    "fi",
    "",
  ].join("\n");

  mkdirSync(hooksDir, { recursive: true });

  if (existsSync(hookPath)) {
    const current = readFileSync(hookPath, "utf8");

    if (current.includes(marker)) {
      console.log(`Pre-commit guard already installed at ${hookPath}.`);
      return;
    }

    writeFileSync(hookPath, `${current.trimEnd()}\n${snippet}`);
  } else {
    writeFileSync(hookPath, `#!/usr/bin/env sh\n${snippet}`);
  }

  try {
    chmodSync(hookPath, 0o755);
  } catch {
    // Windows does not require POSIX execute bits.
  }

  console.log(`Installed pre-commit guard at ${hookPath}.`);
}

// Respects `core.hooksPath` (Husky, Lefthook, `.githooks`) and git worktrees via `git rev-parse --git-path hooks`.
function resolveHooksDir(root: string) {
  try {
    const raw = execSync("git rev-parse --git-path hooks", { cwd: root, encoding: "utf8" }).trim();

    if (raw) return path.resolve(root, raw);
  } catch {
    // Fall back to direct `.git` inspection when `git` is unavailable.
  }

  return path.join(resolveGitCommonDir(root), "hooks");
}

// Handles both regular `.git/` directories and git worktrees (resolving `commondir` so hooks live in the shared `.git/hooks/`).
function resolveGitCommonDir(root: string) {
  const dotGit = path.join(root, ".git");

  if (!existsSync(dotGit)) throw new Error(`Not a git repository: ${root}`);

  if (statSync(dotGit).isDirectory()) return dotGit;

  const content = readFileSync(dotGit, "utf8").trim();
  const match = content.match(/^gitdir:\s*(.+)$/);

  if (!match?.[1]) throw new Error(`Unsupported .git file format at ${dotGit}`);

  const gitDir = path.resolve(root, match[1]);
  const commonDirFile = path.join(gitDir, "commondir");

  return existsSync(commonDirFile) ? path.resolve(gitDir, readFileSync(commonDirFile, "utf8").trim()) : gitDir;
}
