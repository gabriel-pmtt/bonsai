import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import path from "node:path";

import {
  collectWorkspacePackages,
  type WorkspacePackage,
  collectMarkdownFiles,
  KIT_ROOT,
  ROOT,
} from "./_helpers";
import { DEFAULT_SKILLS } from "../kit/packages/cli/src/bin/commands/sync/_private/package-doc-map/package-doc-map";
import { CLI_COMMANDS } from "../kit/packages/cli/src/bin/_private/cli-package";

function collectExportedSymbolsFromDts(dtsPath: string, visited = new Set<string>()): Set<string> {
  const resolved = path.resolve(dtsPath);
  if (visited.has(resolved) || !existsSync(resolved)) return new Set();
  visited.add(resolved);

  const content = readFileSync(resolved, "utf8");
  const symbols = new Set<string>();

  // `export declare function|const|class|type|interface|enum Foo`
  for (const m of content.matchAll(
    /export\s+(?:declare\s+)?(?:async\s+)?(?:function|const|let|var|class|type|interface|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)/g,
  )) {
    if (m[1]) symbols.add(m[1]);
  }

  // `export { Foo, type Bar as Baz }` (with or without `from "..."`)
  for (const m of content.matchAll(/export\s+(?:type\s+)?\{([^}]+)\}/g)) {
    const body = m[1] ?? "";
    for (const part of body.split(",")) {
      const cleaned = part
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/.*/g, "")
        .trim()
        .replace(/^type\s+/, "");
      if (!cleaned) continue;
      const aliasMatch = cleaned.match(/\bas\s+([A-Za-z_$][A-Za-z0-9_$]*)$/);
      const name = aliasMatch?.[1] ?? cleaned.split(/\s+/)[0];
      if (name) symbols.add(name);
    }
  }

  // Follow relative `export * from "./..."`
  for (const m of content.matchAll(/export\s+\*\s+from\s+["'](\.[^"']+)["']/g)) {
    const rel = m[1];
    if (!rel) continue;
    const base = path.resolve(path.dirname(resolved), rel);
    const candidates = [
      base,
      `${base}.d.ts`,
      `${base}.d.mts`,
      base.replace(/\.js$/, ".d.ts"),
      path.join(base, "index.d.ts"),
    ];
    const target = candidates.find((c) => existsSync(c) && statSync(c).isFile());
    if (target) {
      for (const sym of collectExportedSymbolsFromDts(target, visited)) symbols.add(sym);
    }
  }

  return symbols;
}

function resolveDtsForExport(pkg: WorkspacePackage, subpath: undefined | string): string | null {
  const key = subpath ? `./${subpath}` : ".";
  const entry = pkg.exports[key];
  if (!entry) return null;
  if (typeof entry === "string") return path.resolve(pkg.dir, entry);
  const rel =
    entry.types ??
    (typeof entry.import === "object" ? entry.import.types : undefined) ??
    (typeof entry.require === "object" ? entry.require.types : undefined) ??
    (typeof entry.default === "object" ? entry.default.types : undefined);
  if (!rel) return null;
  return path.resolve(pkg.dir, rel);
}

describe("repo contracts (packages, exports, skills, CLI commands)", () => {
  const mdFiles = collectMarkdownFiles();
  const packages = collectWorkspacePackages();

  it("all @bonsai-dev/* packages and subpaths referenced in markdown exist in the workspace", () => {
    const pkgRe = /@bonsai-dev\/([a-z0-9-]+)(?:\/([a-z0-9._-]+))?/g;
    const problems: string[] = [];

    for (const filePath of mdFiles) {
      const relFile = path.relative(ROOT, filePath).replace(/\\/g, "/");
      const lines = readFileSync(filePath, "utf8").split(/\r?\n/);

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i] ?? "";
        for (const match of line.matchAll(pkgRe)) {
          const pkgShort = match[1];
          const rawSubpath = match[2]?.replace(/[.,:;)]+$/, "");
          if (!pkgShort || pkgShort.endsWith("-")) continue; // skips placeholders like `@bonsai-dev/*` or `@bonsai-dev/<package>`

          const fullName = `@bonsai-dev/${pkgShort}`;
          const pkg = packages.get(fullName);
          if (!pkg) {
            problems.push(`${relFile}:${i + 1} -> unknown package ${fullName}`);
            continue;
          }

          if (!rawSubpath) continue;
          const exportKey = `./${rawSubpath}`;
          const isExported = exportKey in pkg.exports;
          const isPackagedFile = pkg.files.includes(rawSubpath) && existsSync(path.join(pkg.dir, rawSubpath));
          if (!isExported && !isPackagedFile) {
            problems.push(`${relFile}:${i + 1} -> unknown subpath ${fullName}/${rawSubpath}`);
          }
        }
      }
    }

    expect(problems).toEqual([]);
  });

  it("all named imports from @bonsai-dev/* in markdown code blocks match real package exports", () => {
    const codeBlockRe = /```(?:ts|tsx|js|mjs|typescript|javascript)\r?\n([\s\S]*?)```/g;
    const importRe = /import\s+(?:type\s+)?\{([^}]+)\}\s+from\s+["'](@bonsai-dev\/([a-z0-9-]+)(?:\/([a-z0-9._-]+))?)["']/g;
    const dtsCache = new Map<string, Set<string>>();
    const problems: string[] = [];

    for (const filePath of mdFiles) {
      const relFile = path.relative(ROOT, filePath).replace(/\\/g, "/");
      const content = readFileSync(filePath, "utf8");

      for (const block of content.matchAll(codeBlockRe)) {
        const code = block[1] ?? "";
        for (const imp of code.matchAll(importRe)) {
          const specifiersRaw = imp[1] ?? "";
          const fullSpecifier = imp[2] ?? "";
          const pkgShort = imp[3];
          const subpath = imp[4];
          if (!pkgShort || pkgShort === "kit") continue;

          const pkg = packages.get(`@bonsai-dev/${pkgShort}`);
          if (!pkg) continue;

          const dtsPath = resolveDtsForExport(pkg, subpath);
          if (!dtsPath || !existsSync(dtsPath)) {
            problems.push(`${relFile} -> missing .d.ts for ${fullSpecifier} (run pnpm build first)`);
            continue;
          }

          let exports = dtsCache.get(dtsPath);
          if (!exports) {
            exports = collectExportedSymbolsFromDts(dtsPath);
            dtsCache.set(dtsPath, exports);
          }

          for (const rawPart of specifiersRaw.split(",")) {
            const cleaned = rawPart.trim().replace(/^type\s+/, "");
            if (!cleaned || cleaned.includes("<") || cleaned === "...") continue;
            const importedName = cleaned.split(/\s+as\s+/)[0]?.trim();
            if (!importedName) continue;
            if (!exports.has(importedName)) {
              problems.push(`${relFile} -> "${importedName}" is not exported by ${fullSpecifier}`);
            }
          }
        }
      }
    }

    expect(problems).toEqual([]);
  });

  it("DEFAULT_SKILLS matches kit/agents/skills/ and markdown skill references resolve", () => {
    const kitSkills = new Set(
      readdirSync(path.join(KIT_ROOT, "agents", "skills"), { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => e.name),
    );
    const repoLocalSkills = new Set(
      existsSync(path.join(ROOT, ".agents", "skills"))
        ? readdirSync(path.join(ROOT, ".agents", "skills"), { withFileTypes: true })
            .filter((e) => e.isDirectory())
            .map((e) => e.name)
        : [],
    );

    expect([...DEFAULT_SKILLS].sort()).toEqual([...kitSkills].sort());

    const knownNonSkillKitNames = new Set<string>();
    for (const pkg of packages.values()) {
      const short = pkg.name.replace(/^@bonsai-dev\//, "");
      knownNonSkillKitNames.add(short);
      for (const bin of pkg.bins) knownNonSkillKitNames.add(bin);
    }

    const problems: string[] = [];
    const kitBacktickRe = /`(bonsai-[a-z0-9-]+)`/g;
    const slashSkillRe = /`\/([a-z][a-z0-9-]+)`/g;

    for (const filePath of mdFiles) {
      const relFile = path.relative(ROOT, filePath).replace(/\\/g, "/");
      const lines = readFileSync(filePath, "utf8").split(/\r?\n/);
      let inCodeBlock = false;

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i] ?? "";
        if (/^\s*```/.test(line)) {
          inCodeBlock = !inCodeBlock;
          continue;
        }
        if (inCodeBlock) continue;

        for (const m of line.matchAll(kitBacktickRe)) {
          const token = m[1];
          if (!token || knownNonSkillKitNames.has(token) || token.startsWith("bonsai-align-")) continue;
          if (!kitSkills.has(token) && !repoLocalSkills.has(token)) {
            problems.push(`${relFile}:${i + 1} -> unknown skill/kit name \`${token}\``);
          }
        }

        for (const m of line.matchAll(slashSkillRe)) {
          const token = m[1];
          if (!token) continue;
          if (!kitSkills.has(token) && !repoLocalSkills.has(token)) {
            problems.push(`${relFile}:${i + 1} -> unknown slash skill \`/${token}\``);
          }
        }
      }
    }

    expect(problems).toEqual([]);
  });

  it("the skills and packages pages list exactly what exists", () => {
    const listed = (page: string) => {
      const text = readFileSync(path.join(ROOT, "docs", page), "utf8");

      return [...text.matchAll(/^- \*\*\[`([^`]+)`\]/gm)].map((m) => m[1]).sort();
    };

    expect(listed("skills.md")).toEqual([...DEFAULT_SKILLS].sort());
    expect(listed("packages.md")).toEqual([...packages.values()].map((pkg) => pkg.name).sort());
  });

  it("all bonsai CLI subcommands referenced in markdown exist", () => {
    const validCommands = new Set<string>(CLI_COMMANDS);
    const cmdRe = /\bbonsai\s+([a-z][a-z0-9-]*)/g;
    const problems: string[] = [];

    for (const filePath of mdFiles) {
      const relFile = path.relative(ROOT, filePath).replace(/\\/g, "/");
      const lines = readFileSync(filePath, "utf8").split(/\r?\n/);

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i] ?? "";
        for (const m of line.matchAll(cmdRe)) {
          const subcmd = m[1];
          if (!subcmd || validCommands.has(subcmd)) continue;
          // Ignore prose like "bonsai configuration" or "bonsai in ..."
          const before = line.slice(0, m.index ?? 0);
          if (!/(?:pnpm(?:\s+exec)?|npx)\s+$/.test(before)) continue;
          problems.push(`${relFile}:${i + 1} -> unknown CLI command "bonsai ${subcmd}"`);
        }
      }
    }

    expect(problems).toEqual([]);
  });

  it("all dual ESM/CJS package exports declare separate import/require types pointing to existing files", () => {
    const problems: string[] = [];

    for (const pkg of packages.values()) {
      for (const [subpath, entry] of Object.entries(pkg.exports)) {
        if (typeof entry === "string") continue;

        if (entry.import && entry.require) {
          const importTypes = typeof entry.import === "object" ? entry.import.types : undefined;
          const requireTypes = typeof entry.require === "object" ? entry.require.types : undefined;

          if (!importTypes || !requireTypes) {
            problems.push(
              `${pkg.name} (${subpath}) -> dual ESM/CJS export must nest "types" under both "import" and "require"`,
            );
            continue;
          }

          if (!existsSync(path.resolve(pkg.dir, importTypes))) {
            problems.push(`${pkg.name} (${subpath}) -> missing import types ${importTypes}`);
          }
          if (!existsSync(path.resolve(pkg.dir, requireTypes))) {
            problems.push(`${pkg.name} (${subpath}) -> missing require types ${requireTypes}`);
          }
        }
      }
    }

    expect(problems).toEqual([]);
  });
});
