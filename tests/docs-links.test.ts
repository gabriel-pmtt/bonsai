import { readFileSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import path from "node:path";

import { findBrokenRelativeLinks } from "../kit/packages/cli/src/bin/_private/markdown-links";
import { collectWorkspacePackages, collectMarkdownFiles, KIT_ROOT, ROOT } from "./_helpers";

const INCLUDE_RE = /^[ \t]*<!--\s*@include\s+(\S+)(?:\s+when\s+(.+?))?\s*-->[ \t]*$/;

const KNOWN_PACKAGES = new Set<string>([
  ...collectWorkspacePackages().keys(),
  ...Object.keys(JSON.parse(readFileSync(path.join(ROOT, "scripts", "frameworks.json"), "utf8")) as Record<string, unknown>),
]);

function findBrokenIncludes(filePath: string) {
  const lines = readFileSync(filePath, "utf8").split(/\r?\n/);
  const broken: string[] = [];
  let inCodeBlock = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock) continue;

    const includeMatch = line.match(INCLUDE_RE);
    if (includeMatch?.[1]) {
      const relFile = path.relative(ROOT, filePath).replace(/\\/g, "/");
      const resolvedInclude = path.resolve(path.dirname(filePath), includeMatch[1]);
      if (!existsSync(resolvedInclude)) {
        broken.push(`${relFile}:${i + 1} -> @include ${includeMatch[1]}`);
      }
      const whenClause = includeMatch[2]?.trim();
      if (whenClause) {
        const atoms = whenClause
          .split(/&&|\|\|/)
          .map((part) => part.trim().replace(/^!/, "").trim())
          .filter(Boolean);

        for (const atom of atoms) {
          if (atom.startsWith("docs/")) {
            const docTarget = path.join(KIT_ROOT, "docs", atom.slice("docs/".length));
            if (!existsSync(docTarget)) {
              broken.push(`${relFile}:${i + 1} -> @include when ${atom} (missing doc path)`);
            }
          } else if (atom.startsWith("pkg:")) {
            const pkgName = atom.slice("pkg:".length).trim();
            if (!KNOWN_PACKAGES.has(pkgName)) {
              broken.push(`${relFile}:${i + 1} -> @include when ${atom} (unknown package)`);
            }
          } else {
            broken.push(`${relFile}:${i + 1} -> @include when ${atom} (unsupported condition)`);
          }
        }
      }
    }
  }

  return broken;
}

function findBrokenLinks(filePath: string) {
  return [
    ...findBrokenIncludes(filePath),
    ...findBrokenRelativeLinks(filePath, ROOT, { resolveBlocksParent: true }),
  ];
}

describe("markdown links", () => {
  it("all relative markdown links in README, AGENTS, docs/, .agents/, automations/, and kit/ resolve", () => {
    const files = collectMarkdownFiles();
    expect(files.length).toBeGreaterThan(0);

    const broken = files.flatMap(findBrokenLinks);
    expect(broken).toEqual([]);
  });
});
