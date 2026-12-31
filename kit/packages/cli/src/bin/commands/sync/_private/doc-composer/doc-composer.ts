// Expands conditional `<!-- @include ./_blocks/<file>.md when <expr> -->` directives in kit docs
// based on the consumer project's active doc paths and installed npm packages.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";

import { normalizeDocPath } from "../../../../_private/cli-package";

export type ComposeContext = {
  installedPackages: Set<string>;
  docPaths: string[];
};

const INCLUDE_RE = /^[ \t]*<!--\s*@include\s+(\S+)(?:\s+when\s+(.+?))?\s*-->[ \t]*$/gm;
const SKIP_SCAN_DIRS = new Set(["node_modules", ".agents", ".turbo", ".next", ".git", "dist", "docs", "bin", "obj"]);

/** Scans root and workspace `package.json` files (up to depth 3) and returns all declared package names. */
export function collectInstalledPackages(projectRoot: string) {
  const packages = new Set<string>();
  scanPackageJsons(projectRoot, 0, packages);
  return packages;
}

/** Evaluates a boolean include condition supporting `&&`, `||`, `!`, doc paths, and `pkg:<name>` atoms. */
export function evaluateCondition(expr: string, ctx: ComposeContext) {
  const orBranches = expr
    .split("||")
    .map((part) => part.trim())
    .filter(Boolean);

  return orBranches.some((branch) =>
    branch
      .split("&&")
      .map((atom) => atom.trim())
      .filter(Boolean)
      .every((atom) => evaluateAtom(atom, ctx)),
  );
}

/** Recursively resolves `@include` directives in a markdown file while guarding against circular or missing includes. */
 
export function composeMarkdown(
  filePath: string,
  content: string,
  ctx: ComposeContext,
  seen: Set<string> = new Set([path.resolve(filePath)]),
): string {
  if (!content.includes("@include")) return content;

  const lineEnding = content.includes("\r\n") ? "\r\n" : "\n";
  const normalized = content.replace(/\r\n/g, "\n");

  const composed = normalized.replace(INCLUDE_RE, (_match, relTarget: string, condition?: string) => {
    if (condition && !evaluateCondition(condition, ctx)) {
      return "";
    }

    const resolvedTarget = path.resolve(path.dirname(filePath), relTarget);
    if (seen.has(resolvedTarget)) {
      throw new Error(`Circular @include detected: ${resolvedTarget}`);
    }
    if (!existsSync(resolvedTarget)) {
      throw new Error(`Missing @include target "${relTarget}" referenced from ${filePath}`);
    }

    const nextSeen = new Set(seen);
    nextSeen.add(resolvedTarget);

    const blockContent = readFileSync(resolvedTarget, "utf8");
    return composeMarkdown(resolvedTarget, blockContent, ctx, nextSeen).replace(/\r\n/g, "\n").trim();
  });

  const cleaned = `${composed.replace(/\n{3,}/g, "\n\n").trimEnd()}\n`;
  return lineEnding === "\r\n" ? cleaned.replace(/\n/g, "\r\n") : cleaned;
}

function evaluateAtom(rawAtom: string, ctx: ComposeContext) {
  const negated = rawAtom.startsWith("!");
  const atom = (negated ? rawAtom.slice(1) : rawAtom).trim();
  const value = evaluatePositiveAtom(atom, ctx);

  return negated ? !value : value;
}

function evaluatePositiveAtom(atom: string, ctx: ComposeContext) {
  if (atom.startsWith("pkg:")) {
    return ctx.installedPackages.has(atom.slice("pkg:".length).trim());
  }

  const normalized = normalizeDocPath(atom);
  if (ctx.docPaths.includes(".")) return true;

  return ctx.docPaths.some(
    (entry) => entry === normalized || entry.startsWith(`${normalized}/`) || normalized.startsWith(`${entry}/`),
  );
}

function scanPackageJsons(dir: string, depth: number, target: Set<string>) {
  if (!existsSync(dir) || depth > 3) return;

  const pkgPath = path.join(dir, "package.json");
  if (existsSync(pkgPath)) {
    readPackageDeps(pkgPath, target);
  }

  if (depth === 3) return;

  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || SKIP_SCAN_DIRS.has(entry.name)) continue;
    scanPackageJsons(path.join(dir, entry.name), depth + 1, target);
  }
}

function readPackageDeps(pkgPath: string, target: Set<string>) {
  try {
    const parsed = JSON.parse(readFileSync(pkgPath, "utf8")) as Record<string, unknown>;
    for (const field of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
      const section = parsed[field];
      if (!section || typeof section !== "object") continue;
      for (const name of Object.keys(section)) {
        target.add(name);
      }
    }
  } catch {
    // Ignore unreadable or non-standard package.json files.
  }
}
