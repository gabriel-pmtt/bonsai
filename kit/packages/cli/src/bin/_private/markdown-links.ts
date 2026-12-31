// Shared relative Markdown link scanner used by both `bonsai check-links` and repo link tests.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";

const LINK_RE = /(?<!!)\[[^\]]*\]\(([^)]+)\)/g;
const IGNORED_TARGET_RE = /^(https?:|mailto:|tel:|data:|file:|#|\/)/i;

export const DEFAULT_IGNORED_DIRS = new Set([
  "node_modules",
  ".svelte-kit",
  "coverage",
  ".output",
  ".vercel",
  ".cache",
  ".state",
  ".turbo",
  ".next",
  ".nuxt",
  "build",
  ".git",
  "dist",
  "out",
]);

/** Walks `rootDir` recursively and returns sorted paths to all `.md` files, skipping build/vendor directories. */
export function collectProjectMarkdownFiles(rootDir: string, ignoredDirs: ReadonlySet<string> = DEFAULT_IGNORED_DIRS) {
  const results: string[] = [];

  const walk = (dir: string) => {
    if (!existsSync(dir)) return;

    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) continue;

      const full = path.join(dir, entry.name);

      if (entry.isDirectory()) {
        if (ignoredDirs.has(entry.name)) continue;
        walk(full);
      } else if (entry.isFile() && entry.name.endsWith(".md")) {
        results.push(full);
      }
    }
  };

  walk(rootDir);
  results.sort();

  return results;
}

/**
 * Finds broken relative Markdown links (`[label](relative/path)`) in a single file.
 * Ignores fenced code blocks, external URLs, root-relative web routes (`/route`), and same-file `#anchors`.
 */
export function findBrokenRelativeLinks(
  filePath: string,
  rootDir: string,
  opts?: { resolveBlocksParent?: boolean },
) {
  const lines = readFileSync(filePath, "utf8").split(/\r?\n/);
  const broken: string[] = [];
  let inCodeBlock = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";

    if (/^\s*```/.test(line)) {
      inCodeBlock = !inCodeBlock;
      continue;
    }

    if (inCodeBlock) continue;

    for (const match of stripInlineCode(line).matchAll(LINK_RE)) {
      const rawTarget = extractLinkTarget(match[1] ?? "");

      if (!rawTarget || IGNORED_TARGET_RE.test(rawTarget)) continue;

      const targetPath = safeDecodeUri(rawTarget.split("#")[0]?.split("?")[0] ?? "");

      if (!targetPath) continue;

      const baseDir =
        opts?.resolveBlocksParent && path.basename(path.dirname(filePath)) === "_blocks"
          ? path.dirname(path.dirname(filePath))
          : path.dirname(filePath);
      const resolved = path.resolve(baseDir, targetPath);

      if (!existsSync(resolved)) {
        const relFile = path.relative(rootDir, filePath).replace(/\\/g, "/");
        broken.push(`${relFile}:${i + 1} -> ${rawTarget}`);
      }
    }
  }

  return broken;
}

function stripInlineCode(line: string) {
  return line.replace(/(`+)([\s\S]*?)\1/g, "");
}

function extractLinkTarget(raw: string) {
  const trimmed = raw.trim();

  if (trimmed.startsWith("<")) {
    const end = trimmed.indexOf(">");
    if (end > 1) return trimmed.slice(1, end).trim();
  }

  return trimmed.split(/\s+/)[0] ?? "";
}

function safeDecodeUri(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
