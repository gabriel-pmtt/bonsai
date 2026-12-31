// Maps installed npm packages to their paired kit doc paths using the staged package-doc map,
// and defines the default skills added when creating a new `bonsai.json`.
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

import { normalizeDocPath, CLI_PKG_ROOT } from "../../../../_private/cli-package";

const MAP_PATH = path.join(CLI_PKG_ROOT, "package-doc-map.json");

export const DEFAULT_SKILLS: readonly string[] = [
  "execution-plan",
  "feature",
  "bonsai-align",
  "bonsai-propose",
  "bonsai-sync",
  "pr-review",
  "product-alignment",
  "review-gate",
  "security-gate",
  "ui-design",
];

/** Loads the build-time generated `package-doc-map.json` mapping package names to doc paths. */
export function loadPackageDocMap() {
  if (!existsSync(MAP_PATH)) return {};
  return JSON.parse(readFileSync(MAP_PATH, "utf8")) as Record<string, readonly string[]>;
}

/** Infers the minimal deduplicated set of doc paths required for the given installed packages (includes `core` by default). */
export function detectDocsFromPackages(
  installedPackages: Set<string>,
  packageDocMap: Record<string, readonly string[]> = loadPackageDocMap(),
  opts?: { includeCore?: boolean },
) {
  const candidates = new Set<string>(opts?.includeCore === false ? [] : ["core"]);

  for (const pkg of installedPackages) {
    const mapped = packageDocMap[pkg];
    if (!mapped) continue;
    for (const docPath of mapped) candidates.add(docPath);
  }

  return pruneCoveredPaths([...candidates]).sort();
}

/** Appends newly detected doc paths that are not already covered by an existing path or parent directory. */
export function mergeDetectedDocs(
  existingDocs: readonly string[],
  detectedDocs: readonly string[],
) {
  const added: string[] = [];
  const merged = [...existingDocs];

  for (const candidate of detectedDocs) {
    if (isCoveredBy(candidate, merged)) continue;
    merged.push(candidate);
    added.push(candidate);
  }

  return { added, docs: merged };
}

function isCoveredBy(target: string, activePaths: readonly string[]) {
  const normalizedTarget = normalizeDocPath(target);

  return activePaths.some((raw) => {
    const entry = normalizeDocPath(raw);
    if (entry === ".") return true;
    if (entry === normalizedTarget) return true;
    return normalizedTarget.startsWith(`${entry}/`);
  });
}

function pruneCoveredPaths(paths: string[]) {
  return paths.filter((candidate) => {
    const others = paths.filter((p) => p !== candidate);
    return !isCoveredBy(candidate, others);
  });
}
