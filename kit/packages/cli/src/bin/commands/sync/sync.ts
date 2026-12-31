// `bonsai sync` command: copies selected skills/hooks into `.agents/` and composed docs into `docs/bonsai/`.
import { writeFileSync, readFileSync, readdirSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";

import {
  IGNORED_AGENT_ENTRIES,
  IGNORED_DOC_ENTRIES,
  AGENTS_SOURCE_DIR,
  CONFIG_FILE_NAME,
  AGENTS_DIR_NAME,
  DOCS_SOURCE_DIR,
  DOCS_DIR_NAME,
  PKG_JSON,
} from "./_private/config";
import { sameFileContent, resolveSyncPlan, walkFiles } from "./_private/files";

/** Synchronizes `.agents/` and `docs/bonsai/` in `projectRoot`. */
export function runSync(projectRoot: string) {
  const { docsDir, docFiles, agentsDir, agentFiles, transformDoc } = resolveSyncPlan({
    projectRoot,
    allowWrite: true,
  });

  if (agentFiles.length === 0 && docFiles.length === 0) {
    throw new Error(`No files matched ${CONFIG_FILE_NAME}. Check the skills/docs listed in ${CONFIG_FILE_NAME}.`);
  }

  const agentStats = syncTarget({
    targetDir: agentsDir,
    selectedFiles: agentFiles,
    sourceDir: AGENTS_SOURCE_DIR,
    ignoredEntries: IGNORED_AGENT_ENTRIES,
  });

  const docStats =
    docFiles.length > 0 || existsSync(docsDir)
      ? syncTarget({
          targetDir: docsDir,
          selectedFiles: docFiles,
          sourceDir: DOCS_SOURCE_DIR,
          transformFile: transformDoc,
          ignoredEntries: IGNORED_DOC_ENTRIES,
        })
      : { copied: 0, removed: 0 };

  const totalFiles = agentFiles.length + docFiles.length;
  const totalCopied = agentStats.copied + docStats.copied;
  const totalRemoved = agentStats.removed + docStats.removed;

  console.log(
    `Synced ${totalFiles} file(s) from ${PKG_JSON.name}@${PKG_JSON.version} ` +
      `(${agentFiles.length} in ${AGENTS_DIR_NAME}/, ${docFiles.length} in ${DOCS_DIR_NAME}/ · ${totalCopied} updated, ${totalRemoved} removed).`,
  );
}

function syncTarget(opts: {
  transformFile?: (srcPath: string, bytes: Buffer) => Buffer;
  ignoredEntries: Set<string>;
  selectedFiles: string[];
  sourceDir: string;
  targetDir: string;
}) {
  mkdirSync(opts.targetDir, { recursive: true });

  const existing = new Set(walkFiles(opts.targetDir, opts.ignoredEntries));
  const selected = new Set(opts.selectedFiles);

  let copied = 0;
  let removed = 0;

  for (const rel of opts.selectedFiles) {
    const src = path.join(opts.sourceDir, rel);
    const dst = path.join(opts.targetDir, rel);
    const rawBytes = readFileSync(src);
    const srcBytes = opts.transformFile ? opts.transformFile(src, rawBytes) : rawBytes;
    const unchanged = existsSync(dst) && sameFileContent(readFileSync(dst), srcBytes);

    if (!unchanged) {
      mkdirSync(path.dirname(dst), { recursive: true });
      writeFileSync(dst, srcBytes);
      copied += 1;
    }
  }

  for (const rel of existing) {
    if (selected.has(rel)) continue;

    rmSync(path.join(opts.targetDir, rel), { force: true });
    removed += 1;
  }

  pruneEmptyDirs(opts.targetDir, opts.ignoredEntries);

  return { copied, removed };
}

function pruneEmptyDirs(dir: string, ignoredEntries: Set<string>) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || ignoredEntries.has(entry.name)) continue;

    const full = path.join(dir, entry.name);
    pruneEmptyDirs(full, ignoredEntries);

    if (readdirSync(full).length === 0) {
      rmSync(full, { force: true, recursive: true });
    }
  }
}
