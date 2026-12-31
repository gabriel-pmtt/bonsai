// Internal ESLint plugin rule capping direct source files per directory, anchored on a single file.
import { basename, dirname } from "node:path";
import { readdirSync } from "node:fs";

const SOURCE_FILE_RE = /\.(?:[cm]?ts|tsx)$/i;
const DECLARATION_FILE_RE = /\.d\.[cm]?ts$/i;
const INDEX_FILE_RE = /^index\.(?:[cm]?ts|tsx)$/i;
const IGNORED_VARIANT_RE = /\.(?:test|spec|stories)\.(?:[cm]?ts|tsx)$/i;

type DirectoryScan = {
  countedFiles: string[];
  parentName: string;
  anchor: string;
};

type RuleContext = {
  report: (descriptor: { message: string; node: unknown }) => void;
  options: Record<string, unknown>[];
  getFilename?: () => string;
  filename?: string;
};

export const maxDirectoryFilesRule = {
  meta: {
    type: "suggestion" as const,
    schema: [
      {
        type: "object",
        additionalProperties: false,
        properties: {
          max: { minimum: 1, type: "integer" },
        },
      },
    ],
  },
  create(context: RuleContext) {
    const filename = context.filename ?? context.getFilename?.() ?? "";
    const opts = context.options[0] ?? {};
    const max = typeof opts.max === "number" ? opts.max : 7;

    return {
      Program(node: unknown) {
        const scan = scanDirectoryForAnchor(filename);
        if (!scan || scan.countedFiles.length <= max) return;

        context.report({
          node,
          message: `Directory \`${scan.parentName}/\` has ${scan.countedFiles.length} source files (max ${max}). Group cohesive related files into \`kebab-case/\` subfolders (or promote a complex child into its own subfolder). Do not invent arbitrary folders for unrelated files — if every file is genuinely independent, disable this rule on this anchor file with a brief reason.`,
        });
      },
    };
  },
};

function scanDirectoryForAnchor(filename: string): DirectoryScan | null {
  if (!filename || filename === "<input>" || filename === "<text>") return null;

  const dir = dirname(filename);
  const currentFile = basename(filename);

  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return null;
  }

  const indexFiles: string[] = [];
  const countedFiles: string[] = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const name = entry.name;
    if (!SOURCE_FILE_RE.test(name) || DECLARATION_FILE_RE.test(name)) continue;

    if (INDEX_FILE_RE.test(name)) {
      indexFiles.push(name);
      continue;
    }

    if (IGNORED_VARIANT_RE.test(name)) continue;
    countedFiles.push(name);
  }

  if (countedFiles.length === 0) return null;

  indexFiles.sort();
  countedFiles.sort();

  const anchor = indexFiles[0] ?? countedFiles[0];
  if (currentFile !== anchor) return null;

  return {
    anchor,
    countedFiles,
    parentName: basename(dir),
  };
}
