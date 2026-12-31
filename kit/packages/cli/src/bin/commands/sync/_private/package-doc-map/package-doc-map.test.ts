import { readFileSync, readdirSync, existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { detectDocsFromPackages, mergeDetectedDocs, DEFAULT_SKILLS } from "./package-doc-map";

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
  "..",
  "..",
  "..",
  "..",
  "..",
  "..",
);
const KIT_ROOT = path.join(REPO_ROOT, "kit");

function collectKitDocsManifests() {
  const packagesRoot = path.join(KIT_ROOT, "packages");
  const results: { docs: string[]; file: string; }[] = [];

  for (const stack of readdirSync(packagesRoot, { withFileTypes: true })) {
    if (!stack.isDirectory()) continue;
    const stackDir = path.join(packagesRoot, stack.name);

    for (const pkg of readdirSync(stackDir, { withFileTypes: true })) {
      if (!pkg.isDirectory()) continue;
      const manifestPath = path.join(stackDir, pkg.name, "kit.docs.json");
      if (!existsSync(manifestPath)) continue;

      const parsed = JSON.parse(readFileSync(manifestPath, "utf8")) as { docs: string[] };
      results.push({ docs: parsed.docs, file: `kit/packages/${stack.name}/${pkg.name}/kit.docs.json` });
    }
  }

  return results;
}

describe("kit.docs.json manifests", () => {
  it("every doc path declared in kit/packages/*/*/kit.docs.json exists in kit/docs/", () => {
    const manifests = collectKitDocsManifests();
    expect(manifests.length).toBeGreaterThan(0);

    const missing: string[] = [];
    for (const manifest of manifests) {
      for (const rel of manifest.docs) {
        if (!existsSync(path.join(KIT_ROOT, "docs", rel))) {
          missing.push(`${manifest.file} -> kit/docs/${rel}`);
        }
      }
    }

    expect(missing).toEqual([]);
  });

  it("every doc path declared in scripts/frameworks.json exists in kit/docs/", () => {
    const frameworksPath = path.join(REPO_ROOT, "scripts", "frameworks.json");
    const frameworks = JSON.parse(readFileSync(frameworksPath, "utf8")) as Record<string, string[]>;
    expect(Object.keys(frameworks).length).toBeGreaterThan(0);

    const missing: string[] = [];
    for (const [pkg, docs] of Object.entries(frameworks)) {
      for (const rel of docs) {
        if (!existsSync(path.join(KIT_ROOT, "docs", rel))) {
          missing.push(`scripts/frameworks.json (${pkg}) -> kit/docs/${rel}`);
        }
      }
    }

    expect(missing).toEqual([]);
  });

  it("every default skill exists in kit/agents/skills/", () => {
    const missing = DEFAULT_SKILLS.filter((skill) => !existsSync(path.join(KIT_ROOT, "agents", "skills", skill)));
    expect(missing).toEqual([]);
  });
});

describe("detectDocsFromPackages", () => {
  const sampleMap: Record<string, readonly string[]> = {
    expo: ["typescript/react", "typescript/expo"],
    "@bonsai-dev/r2": ["typescript/node/files.md", "typescript/node/r2.md"],
  };

  it("always includes core and pulls React for Expo and paired docs for r2", () => {
    const docs = detectDocsFromPackages(new Set(["@bonsai-dev/r2", "expo"]), sampleMap);
    expect(docs).toEqual([
      "core",
      "typescript/expo",
      "typescript/node/files.md",
      "typescript/node/r2.md",
      "typescript/react",
    ]);
  });

  it("omits core when includeCore is false (incremental detection on existing configs)", () => {
    const docs = detectDocsFromPackages(new Set(["@bonsai-dev/r2"]), sampleMap, { includeCore: false });
    expect(docs).toEqual(["typescript/node/files.md", "typescript/node/r2.md"]);
    expect(detectDocsFromPackages(new Set(), sampleMap, { includeCore: false })).toEqual([]);
  });

  it("deduplicates child paths already covered by a parent folder", () => {
    const { docs, added } = mergeDetectedDocs(
      ["core", "typescript/node"],
      ["core", "typescript/node/files.md", "typescript/node/r2.md", "database/redis"],
    );

    expect(added).toEqual(["database/redis"]);
    expect(docs).toEqual(["core", "typescript/node", "database/redis"]);
  });
});
