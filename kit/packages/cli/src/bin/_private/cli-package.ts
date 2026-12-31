// Shared CLI package metadata and doc-path normalization helpers.
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

type PackageJson = {
  version: string;
  name: string;
};

export const CLI_COMMANDS = ["sync", "check", "check-links", "install-hook", "gate-guard", "pr-review", "help"] as const;
export const CLI_PKG_ROOT = findCliPackageRoot(path.dirname(fileURLToPath(import.meta.url)));
export const PKG_JSON = JSON.parse(readFileSync(path.join(CLI_PKG_ROOT, "package.json"), "utf8")) as PackageJson;

/** Normalizes a doc path entry from `bonsai.json` or `@include` directives. */
export function normalizeDocPath(raw: string) {
  const cleaned = raw.replace(/\\/g, "/").trim().replace(/^\/+|\/+$/g, "");
  if (!cleaned) return "";
  if (cleaned === "docs" || cleaned === "bonsai" || cleaned === "engineering") return ".";
  if (cleaned.startsWith("docs/")) return cleaned.slice("docs/".length);
  if (cleaned.startsWith("bonsai/")) return cleaned.slice("bonsai/".length);
  return cleaned;
}

// Walks up to the CLI package root so path resolution works both when bundled and in tests.
function findCliPackageRoot(startDir: string) {
  let dir = startDir;
  while (true) {
    if (existsSync(path.join(dir, "package.json"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return startDir;
    dir = parent;
  }
}
