// Stages kit agents and docs into the CLI package, and generates the config schema and package-to-doc map.
// Runs automatically during the CLI package build.

import { writeFileSync, readFileSync, readdirSync, existsSync, cpSync, rmSync } from "node:fs";
import path from "node:path";

type KitDocsManifest = {
  package?: string;
  docs: string[];
};

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const KIT_ROOT = path.join(REPO_ROOT, "kit");
const CLI_PKG_ROOT = path.join(KIT_ROOT, "packages", "cli");
const FRAMEWORKS_MANIFEST_PATH = path.join(REPO_ROOT, "scripts", "frameworks.json");
const REPO_BLOB_BASE = "https://github.com/gabriel-pmtt/bonsai/blob/main";
const REPO_RAW_BASE = "https://raw.githubusercontent.com/gabriel-pmtt/bonsai/main";

const COPIES: { skipEntries?: Set<string>; from: string; to: string; }[] = [
  {
    skipEntries: new Set([".state"]),
    from: path.join(KIT_ROOT, "agents"),
    to: path.join(CLI_PKG_ROOT, "agents"),
  },
  {
    from: path.join(KIT_ROOT, "docs"),
    to: path.join(CLI_PKG_ROOT, "docs"),
  },
];

for (const { to, from, skipEntries } of COPIES) {
  if (!existsSync(from)) {
    throw new Error(`Missing shared asset source: ${from}`);
  }
  rmSync(to, { force: true, recursive: true });
  cpSync(from, to, {
    recursive: true,
    filter: skipEntries ? (src) => !skipEntries.has(path.basename(src)) : undefined,
  });
  normalizeDirLineEndings(to);
}

stageCliReadme();
generatePackageDocMap();
generateConfigSchema();

console.log(`Staged shared assets, schema.json, and package-doc-map.json into ${CLI_PKG_ROOT}`);

function normalizeDirLineEndings(dir: string) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      normalizeDirLineEndings(full);
      continue;
    }
    if (!entry.isFile()) continue;

    const bytes = readFileSync(full);
    if (bytes.includes(0)) continue;

    const text = bytes.toString("utf8");
    if (text.includes("\r\n")) {
      writeFileSync(full, text.replace(/\r\n/g, "\n"), "utf8");
    }
  }
}

function stageCliReadme() {
  const raw = readFileSync(path.join(REPO_ROOT, "README.md"), "utf8").replace(/\r\n/g, "\n");
  const rewritten = raw
    .replace(/\]\((?!https?:|mailto:|#)([^)\s]+)\)/g, `](${REPO_BLOB_BASE}/$1)`)
    .replace(/src="(docs\/[^"]+)"/g, `src="${REPO_RAW_BASE}/$1"`);
  writeFileSync(path.join(CLI_PKG_ROOT, "README.md"), rewritten, "utf8");
}

// ── Package → docs map (from per-package `kit.docs.json` manifests) ───────────

function generatePackageDocMap() {
  const map: Record<string, readonly string[]> = {};
  const packagesRoot = path.join(KIT_ROOT, "packages");

  if (existsSync(packagesRoot)) {
    for (const stackEntry of readdirSync(packagesRoot, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    )) {
      if (!stackEntry.isDirectory()) continue;
      const stackDir = path.join(packagesRoot, stackEntry.name);

      for (const pkgEntry of readdirSync(stackDir, { withFileTypes: true }).sort((a, b) =>
        a.name.localeCompare(b.name),
      )) {
        if (!pkgEntry.isDirectory()) continue;
        const pkgDir = path.join(stackDir, pkgEntry.name);
        const manifestPath = path.join(pkgDir, "kit.docs.json");
        if (!existsSync(manifestPath)) continue;

        const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as KitDocsManifest;
        const pkgName = manifest.package ?? resolvePackageName(pkgDir);

        if (!pkgName) {
          throw new Error(`Could not resolve package name for ${manifestPath}. Set "package" or add a package manifest.`);
        }

        if (manifest.docs.length > 0) {
          map[pkgName] = manifest.docs;
        }
      }
    }
  }

  const frameworkDocs = JSON.parse(readFileSync(FRAMEWORKS_MANIFEST_PATH, "utf8")) as Record<string, readonly string[]>;
  for (const [pkg, docs] of Object.entries(frameworkDocs)) {
    map[pkg] = docs;
  }

  writeFileSync(path.join(CLI_PKG_ROOT, "package-doc-map.json"), `${JSON.stringify(map, null, 2)}\n`, "utf8");
}

function resolvePackageName(pkgDir: string) {
  const pkgJsonPath = path.join(pkgDir, "package.json");
  if (existsSync(pkgJsonPath)) {
    const parsed = JSON.parse(readFileSync(pkgJsonPath, "utf8")) as { name?: string };
    if (parsed.name) return parsed.name;
  }

  const csproj = readdirSync(pkgDir).find((f) => f.endsWith(".csproj"));
  if (csproj) {
    const xml = readFileSync(path.join(pkgDir, csproj), "utf8");
    const match = xml.match(/<PackageId>([^<]+)<\/PackageId>/);
    return match?.[1]?.trim() || csproj.replace(/\.csproj$/, "");
  }

  return null;
}

// ── Schema generation ─────────────────────────────────────────────────────────

function generateConfigSchema() {
  const skillsDir = path.join(KIT_ROOT, "agents", "skills");
  const skills = readdirSync(skillsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  const docs = collectDocEntries(path.join(KIT_ROOT, "docs")).sort();

  const schema = {
    type: "object",
    additionalProperties: false,
    required: ["skills", "docs"],
    title: "bonsai configuration",
    $schema: "http://json-schema.org/draft-07/schema#",
    description: "Declares which skills and engineering docs this project syncs from @bonsai-dev/cli.",
    properties: {
      $schema: { type: "string" },
      docs: {
        type: "array",
        uniqueItems: true,
        items: { enum: docs, type: "string" },
      },
      skills: {
        type: "array",
        uniqueItems: true,
        items: { enum: skills, type: "string" },
      },
    },
  };

  writeFileSync(path.join(CLI_PKG_ROOT, "schema.json"), `${JSON.stringify(schema, null, 2)}\n`, "utf8");

  const kitDocsSchema = {
    type: "object",
    required: ["docs"],
    additionalProperties: false,
    title: "kit.docs.json manifest",
    $schema: "http://json-schema.org/draft-07/schema#",
    description: "Declares which kit doc paths are paired with this package.",
    properties: {
      $schema: { type: "string" },
      package: { type: "string" },
      docs: {
        type: "array",
        uniqueItems: true,
        items: { enum: docs, type: "string" },
      },
    },
  };

  writeFileSync(
    path.join(REPO_ROOT, "scripts", "kit.docs.schema.json"),
    `${JSON.stringify(kitDocsSchema, null, 2)}\n`,
    "utf8",
  );
}

function collectDocEntries(rootDir: string, relDir = "") {
  const current = relDir ? path.join(rootDir, relDir) : rootDir;
  const entries: string[] = [];

  for (const item of readdirSync(current, { withFileTypes: true })) {
    if (item.isDirectory()) {
      if (item.name === "_blocks") continue;
      const rel = relDir ? `${relDir}/${item.name}` : item.name;
      entries.push(rel);
      entries.push(...collectDocEntries(rootDir, rel));
    } else if (item.isFile() && item.name.endsWith(".md") && !(relDir === "" && item.name === "README.md")) {
      entries.push(relDir ? `${relDir}/${item.name}` : item.name);
    }
  }

  return entries;
}
