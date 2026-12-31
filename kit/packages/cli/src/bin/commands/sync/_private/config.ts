// Shared configuration, constants, and `bonsai.json` loader used by the `sync` and `check` commands.
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";

import { detectDocsFromPackages, mergeDetectedDocs, DEFAULT_SKILLS } from "./package-doc-map/package-doc-map";
import { normalizeDocPath, CLI_PKG_ROOT, PKG_JSON } from "../../../_private/cli-package";

type KitConfig = {
  $schema?: string;
  skills: string[];
  docs: string[];
};

export { CLI_PKG_ROOT, PKG_JSON };
export const AGENTS_SOURCE_DIR = path.join(CLI_PKG_ROOT, "agents");
export const DOCS_SOURCE_DIR = path.join(CLI_PKG_ROOT, "docs");

export const AGENTS_DIR_NAME = ".agents";
export const DOCS_DIR_NAME = "docs/bonsai";
export const CONFIG_FILE_NAME = "bonsai.json";
export const LOCK_FILE_NAME = ".bonsai-lock.json";

export const ALWAYS_INCLUDE_AGENT_FILES = new Set(["hooks.json"]);
export const ALWAYS_INCLUDE_DOC_FILES = new Set(["README.md"]);
export const IGNORED_AGENT_ENTRIES = new Set([LOCK_FILE_NAME, ".state"]);
export const IGNORED_DOC_ENTRIES = new Set(["rejected.md"]);
export const IGNORED_DOC_DIRS = new Set(["_blocks"]);

const CONFIG_SCHEMA_REF = "./node_modules/@bonsai-dev/cli/schema.json";

/**
 * Loads `bonsai.json` from the consumer project and normalizes its skill/doc paths.
 * When `allowWrite` is true (`sync`), creates the config if missing and appends docs inferred
 * from newly installed packages.
 */
export function loadConfig(opts: { installedPackages: Set<string>; projectRoot: string; allowWrite: boolean }) {
  const configFile = path.join(opts.projectRoot, CONFIG_FILE_NAME);

  if (existsSync(configFile)) {
    const parsed = JSON.parse(readFileSync(configFile, "utf8")) as Partial<KitConfig>;
    const skills = Array.isArray(parsed.skills) ? parsed.skills : [];
    let docs = Array.isArray(parsed.docs) ? parsed.docs : [];

    if (opts.allowWrite) {
      const detected = detectDocsFromPackages(opts.installedPackages, undefined, { includeCore: false });
      const merged = mergeDetectedDocs(docs, detected);

      if (merged.added.length > 0) {
        docs = merged.docs;
        const nextConfig: KitConfig = {
          docs,
          skills,
          $schema: parsed.$schema ?? CONFIG_SCHEMA_REF,
        };
        writeFileSync(configFile, `${JSON.stringify(nextConfig, null, 2)}\n`);
        console.log(`Added docs to ${CONFIG_FILE_NAME} from installed packages: ${merged.added.join(", ")}`);
      }
    }

    const agentPaths = skills.map(normalizeSkillEntry).filter(Boolean);
    const docPaths = docs.map(normalizeDocPath).filter(Boolean);
    return { docPaths, agentPaths };
  }

  if (!opts.allowWrite) {
    throw new Error(`Missing ${CONFIG_FILE_NAME} at ${opts.projectRoot}.`);
  }

  const created: KitConfig = {
    $schema: CONFIG_SCHEMA_REF,
    skills: [...DEFAULT_SKILLS],
    docs: detectDocsFromPackages(opts.installedPackages),
  };
  writeFileSync(configFile, `${JSON.stringify(created, null, 2)}\n`);
  console.log(`Created ${CONFIG_FILE_NAME} from installed packages (${created.docs.join(", ")}).`);

  const agentPaths = created.skills.map(normalizeSkillEntry);
  const docPaths = created.docs.map(normalizeDocPath);
  return { docPaths, agentPaths };
}

function normalizeSkillEntry(raw: string) {
  const cleaned = raw.replace(/\\/g, "/").trim().replace(/^\/+|\/+$/g, "");
  if (!cleaned) return "";
  return cleaned.startsWith("skills/") ? cleaned : `skills/${cleaned}`;
}
