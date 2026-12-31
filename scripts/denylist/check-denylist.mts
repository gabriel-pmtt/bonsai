#!/usr/bin/env node
// Scans staged (`--staged`) or tracked files against the local denylist terms file to block project-specific leaks.
// Triggered by the repo pre-commit hook and `pnpm check:denylist`.

import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";

type DenylistTerm = {
  project: string;
  lower: string;
  raw: string;
};

type Finding = {
  hits: DenylistTerm[];
  location: string;
  preview: string;
};

const RELATIVE_DENYLIST = join("scripts", "denylist", "denylist.json");

function gitPath(args: string[]) {
  try {
    const out = execFileSync("git", args, { encoding: "utf8" }).trim();
    return out.length > 0 ? out : undefined;
  } catch {
    return undefined;
  }
}

function resolveDenylistPath() {
  const explicit = process.env.BONSAI_DENYLIST?.trim();
  if (explicit) {
    if (!existsSync(explicit)) {
      console.error(`[denylist] Warning: BONSAI_DENYLIST points to missing file: ${explicit}`);
      return undefined;
    }
    return explicit;
  }

  const candidates: string[] = [];

  const worktreeRoot = gitPath(["rev-parse", "--show-toplevel"]);
  if (worktreeRoot) {
    candidates.push(join(worktreeRoot, RELATIVE_DENYLIST));
  }

  const gitCommonDir = gitPath(["rev-parse", "--git-common-dir"]);
  if (gitCommonDir) {
    const mainRepoRoot = dirname(resolve(gitCommonDir));
    const mainCandidate = join(mainRepoRoot, RELATIVE_DENYLIST);
    if (!candidates.includes(mainCandidate)) {
      candidates.push(mainCandidate);
    }
  }

  candidates.push(join(homedir(), ".bonsai", "denylist.json"));

  return candidates.find((candidate) => existsSync(candidate));
}

function loadTerms(filePath: string) {
  if (!existsSync(filePath)) {
    return [];
  }

  const parsed: unknown = JSON.parse(readFileSync(filePath, "utf8"));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`Invalid denylist format in ${filePath}: expected a JSON object of string arrays.`);
  }

  const terms: DenylistTerm[] = [];
  for (const [project, entries] of Object.entries(parsed)) {
    if (!Array.isArray(entries)) {
      continue;
    }
    for (const entry of entries) {
      if (typeof entry !== "string") {
        continue;
      }
      const trimmed = entry.trim();
      if (trimmed.length > 0) {
        terms.push({ project, raw: trimmed, lower: trimmed.toLowerCase() });
      }
    }
  }

  return terms;
}

function findMatches(text: string, terms: readonly DenylistTerm[]) {
  const lower = text.toLowerCase();
  return terms.filter((term) => lower.includes(term.lower));
}

function truncate(line: string, maxLength = 140) {
  const trimmed = line.trim();
  return trimmed.length > maxLength ? `${trimmed.slice(0, maxLength)}...` : trimmed;
}

function checkStaged(terms: readonly DenylistTerm[]) {
  const findings: Finding[] = [];
  const stagedNames = execFileSync(
    "git",
    ["-c", "core.quotePath=false", "diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"],
    { encoding: "utf8", maxBuffer: 50 * 1024 * 1024 },
  );

  for (const filePath of stagedNames.split("\0")) {
    if (!filePath) continue;
    const pathHits = findMatches(filePath, terms);
    if (pathHits.length > 0) {
      findings.push({
        hits: pathHits,
        location: filePath,
        preview: `(file path) ${filePath}`,
      });
    }
  }

  const diff = execFileSync(
    "git",
    ["-c", "core.quotePath=false", "diff", "--cached", "--unified=0", "--no-color", "--src-prefix=a/", "--dst-prefix=b/"],
    { encoding: "utf8", maxBuffer: 50 * 1024 * 1024 },
  );

  let currentFile = "";

  for (const line of diff.split(/\r?\n/)) {
    if (line.startsWith("+++ b/")) {
      currentFile = line.slice(6);
      continue;
    }

    if (line.startsWith("+") && !line.startsWith("+++")) {
      const added = line.slice(1);
      const hits = findMatches(added, terms);
      if (hits.length > 0) {
        findings.push({
          hits,
          preview: `+ ${truncate(added)}`,
          location: currentFile || "(staged)",
        });
      }
    }
  }

  return findings;
}

function checkCommitMsg(filePath: undefined | string, terms: readonly DenylistTerm[]) {
  if (!filePath || !existsSync(filePath)) {
    return [];
  }

  const content = readFileSync(filePath, "utf8");
  const findings: Finding[] = [];

  for (const line of content.split(/\r?\n/)) {
    if (line.startsWith("#") || line.trim().length === 0) {
      continue;
    }
    const hits = findMatches(line, terms);
    if (hits.length > 0) {
      findings.push({ hits, location: "commit-msg", preview: truncate(line) });
    }
  }

  return findings;
}

function main() {
  const denylistPath = resolveDenylistPath();
  if (!denylistPath) {
    console.error("[denylist] Warning: no denylist.json found, so private project terms are NOT being checked.");
    process.exit(0);
  }

  const terms = loadTerms(denylistPath);
  if (terms.length === 0) {
    process.exit(0);
  }

  const args = process.argv.slice(2);
  const mode = args[0] ?? "--staged";

  let findings: Finding[] = [];
  if (mode === "--staged") {
    findings = checkStaged(terms);
  } else if (mode === "--commit-msg") {
    findings = checkCommitMsg(args[1], terms);
  } else {
    console.error(`Unknown option: ${mode}. Use --staged or --commit-msg <file>.`);
    process.exit(2);
  }

  if (findings.length === 0) {
    process.exit(0);
  }

  console.error("\n[denylist] Blocked: found restricted term(s) from your local denylist:\n");
  for (const { hits, preview, location } of findings) {
    const formattedHits = hits.map((h) => `${JSON.stringify(h.raw)} (${h.project})`).join(", ");
    console.error(`  ${location}`);
    console.error(`    ${preview}`);
    console.error(`      matched: ${formattedHits}\n`);
  }
  console.error("Replace project-specific terms with generic examples before committing.");
  console.error(`(Denylist file: ${denylistPath})\n`);
  process.exit(1);
}

main();
