import { writeFileSync, readFileSync, mkdtempSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { spawnSync, execSync } from "node:child_process";
import { afterEach, describe, expect, it } from "vitest";
import { tmpdir } from "node:os";
import path from "node:path";

import { CLI_PKG_ROOT } from "../_private/cli-package";
import { resolveProjectRoot } from "./gate-guard";
import { runInstallHook } from "./install-hook";

const KIT_BIN = path.join(CLI_PKG_ROOT, "dist", "bin", "bonsai.js");
const tempDirs: string[] = [];

function makeTempDir() {
  const dir = mkdtempSync(path.join(tmpdir(), "bonsai-cli-hooks-"));
  tempDirs.push(dir);
  return dir;
}

function initGitRepo(dir: string) {
  mkdirSync(dir, { recursive: true });
  execSync("git init -b main", { cwd: dir, stdio: "ignore" });
  execSync('git config user.email "test@example.com"', { cwd: dir, stdio: "ignore" });
  execSync('git config user.name "Test"', { cwd: dir, stdio: "ignore" });
  writeFileSync(path.join(dir, "README.md"), "init\n");
  execSync("git add README.md && git commit -m init", { cwd: dir, stdio: "ignore" });
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { force: true, recursive: true });
  }
});

describe("install-hook", () => {
  it("installs idempotently in a regular repo and resolves shared hooks in a git worktree", () => {
    const base = makeTempDir();
    const mainDir = path.join(base, "main");
    const wtDir = path.join(base, "wt-1");
    initGitRepo(mainDir);
    execSync(`git worktree add -b feat/hook "${wtDir}"`, { cwd: mainDir, stdio: "ignore" });

    runInstallHook(wtDir);
    runInstallHook(mainDir);

    const hook = readFileSync(path.join(mainDir, ".git", "hooks", "pre-commit"), "utf8");
    expect(hook.match(/# bonsai-guard/g)?.length).toBe(1);
    expect(hook).toContain("pnpm exec bonsai check || exit 1");
  });

  it("respects custom core.hooksPath", () => {
    const repo = path.join(makeTempDir(), "custom-hooks");
    initGitRepo(repo);
    execSync("git config core.hooksPath .githooks", { cwd: repo, stdio: "ignore" });

    runInstallHook(repo);

    const hook = readFileSync(path.join(repo, ".githooks", "pre-commit"), "utf8");
    expect(hook).toContain("# bonsai-guard");
    expect(hook).toContain("docs/bonsai/");
  });
});

describe("gate-guard CLI (--cwd, typecheck detection, truncation)", () => {
  it("passes on a clean repo and blocks with truncated output when the repo typecheck script fails", () => {
    const repo = path.join(makeTempDir(), "gate-repo");
    initGitRepo(repo);

    const clean = spawnSync(process.execPath, [KIT_BIN, "gate-guard", "--cwd", repo, "--harness=antigravity"], {
      encoding: "utf8",
      input: JSON.stringify({ conversationId: "conv-1" }),
    });
    expect(clean.status).toBe(0);
    expect(clean.stdout.trim()).toBe("{}");

    writeFileSync(
      path.join(repo, "package.json"),
      JSON.stringify({
        name: "gate-fixture",
        scripts: { typecheck: 'node -e "console.error(\'x\'.repeat(3500)); process.exit(1)"' },
      }),
    );
    mkdirSync(path.join(repo, "src"), { recursive: true });
    writeFileSync(path.join(repo, "src", "index.ts"), "export const value = 1;\n");

    const dirty = spawnSync(process.execPath, [KIT_BIN, "gate-guard", "--cwd", repo, "--harness=antigravity"], {
      encoding: "utf8",
      input: JSON.stringify({ conversationId: "conv-1" }),
    });
    expect(dirty.status).toBe(0);
    const payload = JSON.parse(dirty.stdout) as { decision: string; reason: string };
    expect(payload.decision).toBe("continue");
    expect(payload.reason).toContain("pnpm run typecheck");
    expect(payload.reason).toContain("… (truncated)");

    const retries = [2, 3, 4].map(() =>
      spawnSync(process.execPath, [KIT_BIN, "gate-guard", "--cwd", repo, "--harness=antigravity"], {
        encoding: "utf8",
        input: JSON.stringify({ conversationId: "conv-1" }),
      }).stdout.includes("continue"),
    );
    expect(retries).toEqual([true, true, false]);
  });

  it("passes parameterized route filenames containing $ verbatim to eslint without shell expansion", () => {
    const repo = path.join(makeTempDir(), "gate-dollar-route");
    initGitRepo(repo);

    writeFileSync(path.join(repo, "package.json"), JSON.stringify({ name: "gate-dollar-fixture" }));
    writeFileSync(path.join(repo, "eslint.config.mjs"), "export default [];\n");

    const binDir = path.join(repo, "node_modules", ".bin");
    mkdirSync(binDir, { recursive: true });
    const shimJs = path.join(binDir, "eslint-check.cjs");
    writeFileSync(
      shimJs,
      [
        'const args = process.argv.slice(2);',
        'if (!args.includes("src/app/projects/$slug/route.tsx")) {',
        '  console.error("unexpected args:", JSON.stringify(args));',
        '  process.exit(1);',
        '}',
      ].join("\n"),
    );

    if (process.platform === "win32") {
      writeFileSync(path.join(binDir, "eslint.cmd"), `@echo off\r\n"${process.execPath}" "${shimJs}" %*\r\n`);
    } else {
      const shPath = path.join(binDir, "eslint");
      writeFileSync(shPath, `#!/usr/bin/env sh\nexec "${process.execPath}" "${shimJs}" "$@"\n`, { mode: 0o755 });
    }

    const routeDir = path.join(repo, "src", "app", "projects", "$slug");
    mkdirSync(routeDir, { recursive: true });
    writeFileSync(path.join(routeDir, "route.tsx"), "export const Route = {};\n");

    const res = spawnSync(process.execPath, [KIT_BIN, "gate-guard", "--cwd", repo, "--harness=antigravity"], {
      encoding: "utf8",
      input: JSON.stringify({ conversationId: "conv-dollar" }),
    });
    expect(res.status).toBe(0);
    expect(res.stdout.trim()).toBe("{}");
  });

  it("writes state to <repoRoot>/.agents/.state/ even when invoked with cwd inside .agents/", () => {
    const repo = path.join(makeTempDir(), "gate-nested-agents");
    initGitRepo(repo);

    const agentsDir = path.join(repo, ".agents");
    mkdirSync(agentsDir, { recursive: true });

    const res = spawnSync(process.execPath, [KIT_BIN, "gate-guard", "--harness=antigravity"], {
      cwd: agentsDir,
      encoding: "utf8",
      input: JSON.stringify({ conversationId: "conv-nested" }),
    });

    expect(res.status).toBe(0);
    expect(res.stdout.trim()).toBe("{}");
    expect(existsSync(path.join(repo, ".agents", ".state", "gate-conv-nested.json"))).toBe(true);
    expect(existsSync(path.join(repo, ".agents", ".agents"))).toBe(false);
  });

  it("strips .agents segments in resolveProjectRoot when outside a git repository", () => {
    const base = makeTempDir();
    const agentsNested = path.join(base, ".agents", "skills");
    mkdirSync(agentsNested, { recursive: true });

    expect(resolveProjectRoot(path.join(base, ".agents"))).toBe(base);
    expect(resolveProjectRoot(agentsNested)).toBe(base);
    expect(resolveProjectRoot(base)).toBe(base);
  });
});
