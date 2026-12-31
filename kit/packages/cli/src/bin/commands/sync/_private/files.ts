// File walking, cone-based path filtering, and markdown composition helpers shared by `sync` and `check`.
import { readdirSync, existsSync } from "node:fs";
import path from "node:path";

import {
  ALWAYS_INCLUDE_AGENT_FILES,
  ALWAYS_INCLUDE_DOC_FILES,
  IGNORED_AGENT_ENTRIES,
  IGNORED_DOC_ENTRIES,
  AGENTS_SOURCE_DIR,
  IGNORED_DOC_DIRS,
  AGENTS_DIR_NAME,
  DOCS_SOURCE_DIR,
  DOCS_DIR_NAME,
  loadConfig,
} from "./config";
import { collectInstalledPackages, type ComposeContext, composeMarkdown } from "./doc-composer/doc-composer";

/** Resolves target directories, selected agent/doc file lists, and the markdown transformer for `sync` and `check`. */
export function resolveSyncPlan(opts: { projectRoot: string; allowWrite: boolean }) {
  const agentsDir = path.join(opts.projectRoot, AGENTS_DIR_NAME);
  const docsDir = path.join(opts.projectRoot, DOCS_DIR_NAME);

  const installedPackages = collectInstalledPackages(opts.projectRoot);
  const { docPaths, agentPaths } = loadConfig({
    installedPackages,
    allowWrite: opts.allowWrite,
    projectRoot: opts.projectRoot,
  });

  const agentFiles = selectConeFiles(walkFiles(AGENTS_SOURCE_DIR, IGNORED_AGENT_ENTRIES), agentPaths, {
    alwaysInclude: ALWAYS_INCLUDE_AGENT_FILES,
  });
  const docFiles =
    docPaths.length > 0
      ? selectConeFiles(walkFiles(DOCS_SOURCE_DIR, IGNORED_DOC_ENTRIES, "", IGNORED_DOC_DIRS), docPaths, {
          alwaysInclude: ALWAYS_INCLUDE_DOC_FILES,
        })
      : [];

  return {
    docsDir,
    docFiles,
    agentsDir,
    agentFiles,
    transformDoc: createDocTransformer(docPaths, installedPackages),
  };
}

/**
 * Returns a file transformer that expands conditional `<!-- @include ... -->` directives
 * inside markdown docs using the project's active doc paths and installed packages.
 */
export function createDocTransformer(docPaths: string[], installedPackages: Set<string>) {
  const ctx: ComposeContext = { docPaths, installedPackages };

  return (srcPath: string, bytes: Buffer) => {
    if (!srcPath.endsWith(".md")) return bytes;
    const text = bytes.toString("utf8");
    const composed = composeMarkdown(srcPath, text, ctx);
    return composed === text ? bytes : Buffer.from(composed, "utf8");
  };
}

/**
 * Selects all files matching the requested paths using git-like cone semantics:
 * includes everything under each requested prefix plus files sitting directly in ancestor
 * directories (e.g., requesting `typescript/react` also pulls root files in `typescript/`).
 */
export function selectConeFiles(
  allFiles: string[],
  requestedPaths: string[],
  opts: { alwaysInclude: Set<string> },
) {
  if (requestedPaths.includes(".")) return allFiles;

  const allFileSet = new Set(allFiles);
  const parentDirs = new Set<string>();

  for (const prefix of requestedPaths) {
    const parts = prefix.split("/");
    const dirParts = allFileSet.has(prefix) ? parts.slice(0, -1) : parts;
    for (let i = 1; i < dirParts.length; i += 1) {
      parentDirs.add(dirParts.slice(0, i).join("/"));
    }
  }

  return allFiles.filter((file) => {
    if (opts.alwaysInclude.has(file)) return true;

    for (const prefix of requestedPaths) {
      if (file === prefix || file.startsWith(`${prefix}/`)) return true;
    }

    const dir = path.posix.dirname(file);

    return dir !== "." && parentDirs.has(dir);
  });
}

/** Recursively lists sorted POSIX-relative file paths under `rootDir`, skipping ignored root entries and dirs. */
export function walkFiles(
  rootDir: string,
  ignoredEntries: Set<string>,
  relDir = "",
  ignoredDirs?: Set<string>,
) {
  if (!existsSync(rootDir)) return [];

  const currentDir = relDir ? path.join(rootDir, relDir) : rootDir;
  const results: string[] = [];

  for (const entry of readdirSync(currentDir, { withFileTypes: true })) {
    if (relDir === "" && ignoredEntries.has(entry.name)) continue;
    if (entry.isDirectory() && ignoredDirs?.has(entry.name)) continue;

    const relPath = relDir ? `${relDir}/${entry.name}` : entry.name;

    if (entry.isDirectory()) {
      results.push(...walkFiles(rootDir, ignoredEntries, relPath, ignoredDirs));
    } else if (entry.isFile()) {
      results.push(relPath);
    }
  }

  return results.sort();
}

/** Compares two file buffers, treating CRLF and LF line endings as equivalent on non-binary files. */
export function sameFileContent(actual: Buffer, expected: Buffer) {
  if (actual.equals(expected)) return true;
  if (actual.includes(0) || expected.includes(0)) return false;

  return actual.toString("utf8").replace(/\r\n/g, "\n") === expected.toString("utf8").replace(/\r\n/g, "\n");
}
