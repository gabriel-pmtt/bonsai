import { writeFileSync, readFileSync, mkdtempSync, existsSync, rmSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";

import { loadPackageDocMap, DEFAULT_SKILLS } from "./_private/package-doc-map/package-doc-map";
import { CLI_PKG_ROOT } from "../../_private/cli-package";
import { checkProjectLinks } from "../check-links";
import { selectConeFiles } from "./_private/files";
import { runCheck } from "./check";
import { runSync } from "./sync";

const KIT_BIN = path.join(CLI_PKG_ROOT, "dist", "bin", "bonsai.js");
const tempDirs: string[] = [];

function makeTempDir() {
  const dir = mkdtempSync(path.join(tmpdir(), "bonsai-cli-sync-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { force: true, recursive: true });
  }
});

describe("sync & check integration", () => {
  it("syncs selected skills/docs, passes check, and fails check when a synced file drifts", () => {
    const projectDir = makeTempDir();
    writeFileSync(path.join(projectDir, "package.json"), JSON.stringify({ name: "consumer-fixture" }));
    writeFileSync(
      path.join(projectDir, "bonsai.json"),
      JSON.stringify({ skills: ["bonsai-align"], docs: ["core/conventions.md"] }),
    );

    runSync(projectDir);

    const syncedDoc = path.join(projectDir, "docs", "bonsai", "core", "conventions.md");
    const unselectedDoc = path.join(projectDir, "docs", "bonsai", "core", "design.md");
    const syncedSkill = path.join(projectDir, ".agents", "skills", "bonsai-align", "SKILL.md");
    expect(existsSync(syncedDoc)).toBe(true);
    expect(existsSync(unselectedDoc)).toBe(false);
    expect(existsSync(syncedSkill)).toBe(true);
    expect(JSON.parse(readFileSync(path.join(projectDir, "bonsai.json"), "utf8"))).toEqual({
      skills: ["bonsai-align"],
      docs: ["core/conventions.md"],
    });

    // Passes immediately after sync, even if git checkout converts LF to CRLF (and re-sync leaves CRLF files untouched).
    expect(() => runCheck(projectDir)).not.toThrow();
    const crlfContent = readFileSync(syncedDoc, "utf8").replace(/\r?\n/g, "\r\n");
    writeFileSync(syncedDoc, crlfContent);
    expect(() => runCheck(projectDir)).not.toThrow();
    runSync(projectDir);
    expect(readFileSync(syncedDoc, "utf8")).toBe(crlfContent);

    // Introduce local drift and verify `check` exits non-zero reporting the modified file.
    writeFileSync(syncedDoc, "# local unauthorized edit\n");
    const drifted = spawnSync(process.execPath, [KIT_BIN, "check", "--cwd", projectDir], { encoding: "utf8" });
    expect(drifted.status).toBe(1);
    expect(drifted.stderr).toContain("modified: docs/bonsai/core/conventions.md");

    // Re-sync restores clean state.
    runSync(projectDir);
    const restored = spawnSync(process.execPath, [KIT_BIN, "check", "--cwd", projectDir], { encoding: "utf8" });
    expect(restored.status).toBe(0);
  });

  it("preserves skills-only configs (docs: []) without re-injecting core", () => {
    const projectDir = makeTempDir();
    writeFileSync(path.join(projectDir, "package.json"), JSON.stringify({ name: "skills-only-fixture" }));
    writeFileSync(
      path.join(projectDir, "bonsai.json"),
      JSON.stringify({ docs: [], skills: ["bonsai-align"] }),
    );

    runSync(projectDir);

    expect(existsSync(path.join(projectDir, "docs", "bonsai"))).toBe(false);
    expect(existsSync(path.join(projectDir, ".agents", "skills", "bonsai-align", "SKILL.md"))).toBe(true);
    expect(JSON.parse(readFileSync(path.join(projectDir, "bonsai.json"), "utf8"))).toEqual({
      docs: [],
      skills: ["bonsai-align"],
    });
    expect(() => runCheck(projectDir)).not.toThrow();
  });

  it("produces zero broken links when any single default skill is synced alone", () => {
    for (const skill of DEFAULT_SKILLS) {
      const projectDir = makeTempDir();
      writeFileSync(path.join(projectDir, "package.json"), JSON.stringify({ name: `single-skill-${skill}` }));
      writeFileSync(path.join(projectDir, "bonsai.json"), JSON.stringify({ docs: [], skills: [skill] }));

      runSync(projectDir);

      expect(checkProjectLinks(projectDir).brokenLinks, `broken links when syncing only "${skill}"`).toEqual([]);
    }
  });

  it("produces zero broken links when any single mapped package is synced via auto-detection", () => {
    const packageDocMap = loadPackageDocMap();
    const targets: (string | null)[] = [null, ...Object.keys(packageDocMap)];

    for (const pkg of targets) {
      const projectDir = makeTempDir();
      const dependencies = pkg ? { [pkg]: "1.0.0" } : {};
      writeFileSync(path.join(projectDir, "package.json"), JSON.stringify({ dependencies, name: "auto-sync-fixture" }));

      runSync(projectDir);

      expect(
        checkProjectLinks(projectDir).brokenLinks,
        `broken links when syncing auto-detected docs for "${pkg ?? "<none>"}"`,
      ).toEqual([]);
    }
  });

  it("selectConeFiles includes ancestor root docs for file entries without pulling sibling files", () => {
    const allFiles = [
      "README.md",
      "core/conventions.md",
      "core/design.md",
      "typescript/conventions.md",
      "typescript/node/architecture.md",
      "typescript/node/trpc.md",
      "typescript/node/files.md",
    ];

    const selected = selectConeFiles(allFiles, ["core/conventions.md", "typescript/node/architecture.md"], {
      alwaysInclude: new Set(["README.md"]),
    });

    expect(selected).toEqual([
      "README.md",
      "core/conventions.md",
      "typescript/conventions.md",
      "typescript/node/architecture.md",
    ]);
  });
});
