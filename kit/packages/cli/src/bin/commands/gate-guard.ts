import { writeFileSync, readFileSync, existsSync, mkdirSync } from "node:fs";
// Stop hook run by .agents/hooks.json (Antigravity) and .claude/settings.json (Claude Code).
// Runs eslint + tsc on dirty code files (blocks up to 3 times if broken).
// Usage: pnpm bonsai gate-guard [--harness=antigravity|claude]
import { basename, dirname, resolve, posix, join } from "node:path";
import { spawnSync, execSync } from "node:child_process";

type HookInput = {
  terminationReason?: string;
  conversationId?: string;
  hookEventName?: string;
  session_id?: string;
};

type GateState = {
  lintBlocks: number;
};

const CODE_FILE = /\.(ts|tsx)$/;
const IGNORED_PREFIX = /^(node_modules|dist|build|\.agents|\.next|\.output)\//;
const ESLINT_CONFIG_FILES = [
  "eslint.config.mjs",
  "eslint.config.js",
  "eslint.config.cjs",
  "eslint.config.mts",
  "eslint.config.ts",
  "eslint.config.cts",
  ".eslintrc",
  ".eslintrc.js",
  ".eslintrc.cjs",
  ".eslintrc.json",
  ".eslintrc.yml",
  ".eslintrc.yaml",
];
const MAX_OUTPUT = 3000;
const MAX_LINT_BLOCKS = 3;

export function runGateGuard(argv: string[], cwdOverride?: string) {
  const input = readInput();
  const harness = detectHarness(argv, input);
  const initialDir = cwdOverride ?? process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
  const root = resolveProjectRoot(initialDir);
  const sessionId = input.session_id ?? input.conversationId ?? "default";
  const state = loadState(root, sessionId);

  if (harness === "antigravity" && input.terminationReason && input.terminationReason !== "NO_TOOL_CALL") {
    return pass(harness);
  }

  const dirtyFiles = listDirtyCodeFiles(root);

  if (dirtyFiles.length === 0) {
    resetState(root, sessionId, state);

    return pass(harness);
  }

  const errors = runCheapChecks(root, dirtyFiles);

  if (errors && state.lintBlocks < MAX_LINT_BLOCKS) {
    state.lintBlocks += 1;
    saveState(root, sessionId, state);

    return block(harness, `Lint/typecheck failed on changed files. Fix it before ending the turn:\n\n${errors}`);
  }

  resetState(root, sessionId, state);

  return pass(harness);
}

/** Resolves the repository root so `.agents/.state/` is never nested when invoked from `.agents/` or a subdirectory. */
export function resolveProjectRoot(startDir: string): string {
  const resolved = resolve(startDir);

  try {
    const topLevel = execSync("git rev-parse --show-toplevel", {
      cwd: resolved,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();

    if (topLevel) return resolve(topLevel);
  } catch {
    // Fall back to stripping `.agents` when `git` is unavailable or outside a repo.
  }

  let current = resolved;

  while (true) {
    if (basename(current) === ".agents") {
      return dirname(current);
    }

    const parent = dirname(current);
    if (parent === current) return resolved;
    current = parent;
  }
}

function listDirtyCodeFiles(root: string) {
  try {
    const status = execSync("git status --porcelain -uall", { cwd: root, encoding: "utf8" });

    return status
      .split("\n")
      .filter(Boolean)
      .map((line) => (line.slice(3).split(" -> ").pop() ?? "").replace(/^"|"$/g, ""))
      .filter((file) => CODE_FILE.test(file) && !IGNORED_PREFIX.test(file) && existsSync(join(root, file)));
  } catch {
    return [];
  }
}

function runCheapChecks(root: string, files: string[]) {
  const byEslintRoot = new Map<string, string[]>();
  const typecheckDirs = new Set<string>();

  for (const file of files) {
    const fileDir = posix.dirname(file);
    const eslintRoot = findNearestDir(fileDir, (dir) => hasEslintConfig(root, dir));

    if (eslintRoot) {
      const list = byEslintRoot.get(eslintRoot) ?? [];
      list.push(file);
      byEslintRoot.set(eslintRoot, list);
    }

    const pkgDir = findNearestDir(fileDir, (dir) => existsSync(join(root, dir, "package.json")));

    if (pkgDir) typecheckDirs.add(pkgDir);
  }

  const eslintFailures = [...byEslintRoot.entries()].map(([eslintRoot, groupFiles]) =>
    run(root, eslintRoot, "pnpm", [
      "exec",
      "eslint",
      ...groupFiles.map((file) => (eslintRoot === "." ? file : posix.relative(eslintRoot, file))),
    ]),
  );
  const typecheckFailures = [...typecheckDirs]
    .filter((dir) => hasTypecheckScript(root, dir) || existsSync(join(root, dir, "tsconfig.json")))
    .map((dir) =>
      run(
        root,
        dir,
        "pnpm",
        hasTypecheckScript(root, dir) ? ["run", "typecheck"] : ["exec", "tsc", "--noEmit"],
      ),
    );
  const text = [...eslintFailures, ...typecheckFailures].filter(Boolean).join("\n\n");

  return text.length > MAX_OUTPUT ? `${text.slice(0, MAX_OUTPUT)}\n… (truncated)` : text;
}

function findNearestDir(startDir: string, predicate: (dir: string) => boolean) {
  let current = startDir;

  while (true) {
    if (predicate(current)) return current;
    if (current === "." || current === "") return null;

    const parent = posix.dirname(current);
    current = parent === current ? "." : parent;
  }
}

function hasEslintConfig(root: string, dir: string) {
  return ESLINT_CONFIG_FILES.some((name) => existsSync(join(root, dir, name)));
}

function hasTypecheckScript(root: string, dir: string) {
  try {
    const pkg = JSON.parse(readFileSync(join(root, dir, "package.json"), "utf8")) as {
      scripts?: Record<string, string>;
    };

    return Boolean(pkg.scripts?.typecheck);
  } catch {
    return false;
  }
}

function run(root: string, cwd: string, bin: string, args: string[]) {
  const fullCwd = join(root, cwd);
  const displayCommand = [bin, ...args.map(formatArg)].join(" ");
  const result =
    process.platform === "win32"
      ? spawnSync([bin, ...args.map(quoteWinArg)].join(" "), {
          shell: true,
          cwd: fullCwd,
          encoding: "utf8",
          timeout: 170_000,
        })
      : spawnSync(bin, args, {
          cwd: fullCwd,
          encoding: "utf8",
          timeout: 170_000,
        });

  if (result.status === 0) return "";

  return `$ (${cwd}) ${displayCommand}\n${((result.stdout ?? "") + (result.stderr ?? "")).trim()}`;
}

function block(harness: string, reason: string) {
  const decision = harness === "antigravity" ? "continue" : "block";

  process.stdout.write(JSON.stringify({ reason, decision }));
}

function pass(harness: string) {
  if (harness === "antigravity") process.stdout.write("{}");
}

function detectHarness(args: string[], payload: HookInput) {
  const flag = args.find((arg) => arg.startsWith("--harness="));

  if (flag) return flag.slice("--harness=".length);

  if (payload.conversationId || payload.hookEventName) return "antigravity";

  return "claude";
}

function formatArg(value: string) {
  return /\s/.test(value) ? `"${value}"` : value;
}

function quoteWinArg(value: string) {
  if (!/[\s"&|<>^()]/.test(value)) return value;
  return `"${value.replace(/"/g, '\\"')}"`;
}

function readInput() {
  try {
    return JSON.parse(readFileSync(0, "utf8")) as HookInput;
  } catch {
    return {};
  }
}

function statePath(root: string, sessionId: string) {
  return join(root, ".agents", ".state", `gate-${sessionId}.json`);
}

function loadState(root: string, sessionId: string) {
  const empty: GateState = { lintBlocks: 0 };

  try {
    return { ...empty, ...(JSON.parse(readFileSync(statePath(root, sessionId), "utf8")) as Partial<GateState>) };
  } catch {
    return empty;
  }
}

function saveState(root: string, sessionId: string, state: GateState) {
  mkdirSync(join(root, ".agents", ".state"), { recursive: true });
  writeFileSync(statePath(root, sessionId), JSON.stringify(state));
}

function resetState(root: string, sessionId: string, state: GateState) {
  state.lintBlocks = 0;
  saveState(root, sessionId, state);
}
