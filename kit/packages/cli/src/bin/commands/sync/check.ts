// `bonsai check` command: verifies `.agents/` and `docs/bonsai/` match the installed package version.
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

import {
  IGNORED_AGENT_ENTRIES,
  IGNORED_DOC_ENTRIES,
  AGENTS_SOURCE_DIR,
  AGENTS_DIR_NAME,
  DOCS_SOURCE_DIR,
  DOCS_DIR_NAME,
  PKG_JSON,
} from "./_private/config";
import { sameFileContent, resolveSyncPlan, walkFiles } from "./_private/files";

/** Verifies synced files in `projectRoot` against the installed kit package; exits 1 on drift. */
export function runCheck(projectRoot: string) {
  const { docsDir, docFiles, agentsDir, agentFiles, transformDoc } = resolveSyncPlan({
    projectRoot,
    allowWrite: false,
  });

  const problems = [
    ...checkTarget({
      targetDir: agentsDir,
      label: AGENTS_DIR_NAME,
      expectedFiles: agentFiles,
      sourceDir: AGENTS_SOURCE_DIR,
      ignoredEntries: IGNORED_AGENT_ENTRIES,
    }),
    ...(docFiles.length > 0 || existsSync(docsDir)
      ? checkTarget({
          targetDir: docsDir,
          label: DOCS_DIR_NAME,
          expectedFiles: docFiles,
          sourceDir: DOCS_SOURCE_DIR,
          transformFile: transformDoc,
          ignoredEntries: IGNORED_DOC_ENTRIES,
        })
      : []),
  ];

  if (problems.length > 0) {
    console.error(`Synced kit files are out of sync with ${PKG_JSON.name}@${PKG_JSON.version}:\n`);
    for (const item of problems) console.error(`  - ${item}`);
    console.error(`\nRun "pnpm bonsai sync" to restore.`);
    process.exit(1);
  }

  console.log(
    `${AGENTS_DIR_NAME}/ (${agentFiles.length}) and ${DOCS_DIR_NAME}/ (${docFiles.length}) match ${PKG_JSON.name}@${PKG_JSON.version}.`,
  );
}

function checkTarget(opts: {
  transformFile?: (srcPath: string, bytes: Buffer) => Buffer;
  ignoredEntries: Set<string>;
  expectedFiles: string[];
  sourceDir: string;
  targetDir: string;
  label: string;
}) {
  if (!existsSync(opts.targetDir)) {
    return [`missing directory: ${opts.label}/`];
  }

  const actualFiles = new Set(walkFiles(opts.targetDir, opts.ignoredEntries));
  const problems: string[] = [];

  for (const rel of opts.expectedFiles) {
    const dst = path.join(opts.targetDir, rel);

    if (!existsSync(dst)) {
      problems.push(`missing: ${opts.label}/${rel}`);
      continue;
    }

    const src = path.join(opts.sourceDir, rel);
    const rawBytes = readFileSync(src);
    const expectedBytes = opts.transformFile ? opts.transformFile(src, rawBytes) : rawBytes;

    if (!sameFileContent(readFileSync(dst), expectedBytes)) {
      problems.push(`modified: ${opts.label}/${rel}`);
    }

    actualFiles.delete(rel);
  }

  for (const extra of actualFiles) {
    problems.push(`unexpected: ${opts.label}/${extra}`);
  }

  return problems;
}
