// Shared markdown and workspace-package discovery helpers for repo-level contract tests.
import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

export type ExportCondition = { default?: string; types?: string } | string;
export type ExportTarget =
  | {
      default?: ExportCondition;
      require?: ExportCondition;
      import?: ExportCondition;
      types?: string;
    }
  | string;

export type WorkspacePackage = {
  exports: Record<string, ExportTarget>;
  files: string[];
  bins: string[];
  name: string;
  dir: string;
};

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const KIT_ROOT = path.join(ROOT, "kit");

export function collectMarkdownFiles() {
  const walk = (dir: string): string[] => {
    if (!existsSync(dir)) return [];
    const results: string[] = [];
    for (const entry of readdirSync(dir)) {
      const full = path.join(dir, entry);
      if (statSync(full).isDirectory()) {
        results.push(...walk(full));
      } else if (entry.endsWith(".md")) {
        results.push(full);
      }
    }
    return results;
  };

  return [
    path.join(ROOT, "README.md"),
    path.join(ROOT, "AGENTS.md"),
    ...walk(path.join(ROOT, "docs")),
    ...walk(path.join(ROOT, ".agents")),
    ...walk(path.join(ROOT, "automations")),
    ...walk(path.join(KIT_ROOT, "docs")),
    ...walk(path.join(KIT_ROOT, "agents")),
  ].filter((f) => existsSync(f));
}

export function collectWorkspacePackages() {
  const packages = new Map<string, WorkspacePackage>();
  const packagesRoot = path.join(KIT_ROOT, "packages");

  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === "node_modules" || entry.name === "dist") continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && entry.name === "package.json") {
        const parsed = JSON.parse(readFileSync(full, "utf8")) as {
          exports?: Record<string, ExportTarget>;
          bin?: Record<string, string> | string;
          files?: string[];
          name?: string;
        };
        if (!parsed.name) continue;
        const bins =
          typeof parsed.bin === "string"
            ? [parsed.name.split("/").pop() ?? parsed.name]
            : Object.keys(parsed.bin ?? {});
        packages.set(parsed.name, {
          bins,
          name: parsed.name,
          dir: path.dirname(full),
          files: parsed.files ?? [],
          exports: parsed.exports ?? {},
        });
      }
    }
  };

  walk(packagesRoot);
  return packages;
}
