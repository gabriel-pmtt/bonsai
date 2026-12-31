// Shared ESLint flat-config preset enforcing file/function size, nesting depth, cyclomatic complexity, and directory file-count limits.
import { bonsaiPlugin } from "./_private/bonsai-plugin";

export type DirectoryFilesOptions = {
  /** Severity override for `bonsai/max-directory-files`. Defaults to `ComplexityOptions["severity"]` (`"error"`). */
  severity?: "error" | "warn";
  /** Extra glob patterns to ignore only for directory file counts (merged with top-level `ignores` without disabling `max-lines`). */
  ignores?: string[];
  /** File globs to lint. Defaults to `["**\/*.{ts,tsx,mts,cts}"]`. */
  files?: string[];
  /** Maximum direct source files per directory (excluding `index.*`, `*.test.*`, `*.spec.*`, `*.stories.*`, `*.d.ts`). Defaults to `7`. */
  max?: number;
};

export type ComplexityOptions = {
  /** Overrides for `.tsx` source files (React components, screens, features). */
  tsx?: {
    /** Maximum lines per function (excluding blank lines and comments). Defaults to `92`. */
    maxLinesPerFunction?: number;
    /** Maximum cyclomatic complexity. Defaults to `20`. */
    complexity?: number;
    /** Maximum lines per file (excluding blank lines and comments). Defaults to `220`. */
    maxLines?: number;
    /** File globs for `.tsx` rules. Defaults to all `.tsx` files. */
    files?: string[];
  };
  /** Overrides for `.ts` source files (logic, API modules, domains, use-cases, hooks, helpers). */
  ts?: {
    /** Maximum lines per function (excluding blank lines and comments). Defaults to `112`. */
    maxLinesPerFunction?: number;
    /** Maximum cyclomatic complexity. Defaults to `18`. */
    complexity?: number;
    /** Maximum lines per file (excluding blank lines and comments). Defaults to `220`. */
    maxLines?: number;
    /** File globs for `.ts` rules. Defaults to all `.ts` files. */
    files?: string[];
  };
  /** Directory-level file count guard (`bonsai/max-directory-files`). Set to `false` to disable. */
  directoryFiles?: DirectoryFilesOptions | false;
  /** Severity for all complexity rules. Defaults to `"error"`. */
  severity?: "error" | "warn";
  /** Glob patterns to ignore across all complexity blocks (e.g. test files or generated files). */
  ignores?: string[];
  /** Maximum nesting depth across covered `.ts` and `.tsx` source files. Defaults to `4`. */
  maxDepth?: number;
};

/**
 * Returns an ESLint flat config array enforcing file size (`max-lines`), function size
 * (`max-lines-per-function`), cyclomatic complexity (`complexity`), nesting depth (`max-depth`),
 * and directory file count (`bonsai/max-directory-files`) across `.ts` and `.tsx` files.
 */
export function complexityConfig(options: ComplexityOptions = {}) {
  const severity = options.severity ?? "error";
  const maxDepth = options.maxDepth ?? 4;
  const baseIgnores = options.ignores ?? [];
  const ignoresBlock = baseIgnores.length ? { ignores: baseIgnores } : {};

  const tsFiles = options.ts?.files ?? ["**/*.ts"];
  const tsComplexity = options.ts?.complexity ?? 18;
  const tsMaxLines = options.ts?.maxLines ?? 220;
  const tsMaxLinesPerFn = options.ts?.maxLinesPerFunction ?? 112;

  const tsxFiles = options.tsx?.files ?? ["**/*.tsx"];
  const tsxComplexity = options.tsx?.complexity ?? 20;
  const tsxMaxLines = options.tsx?.maxLines ?? 220;
  const tsxMaxLinesPerFn = options.tsx?.maxLinesPerFunction ?? 92;

  const configs: {
    plugins?: Record<string, unknown>;
    rules: Record<string, unknown>;
    ignores?: string[];
    files: string[];
    name: string;
  }[] = [
    {
      ...ignoresBlock,
      files: tsFiles,
      name: "@bonsai-dev/eslint/complexity-ts",
      rules: {
        "max-depth": [severity, maxDepth],
        complexity: [severity, tsComplexity],
        "max-lines": [severity, { max: tsMaxLines, skipComments: true, skipBlankLines: true }],
        "max-lines-per-function": [
          severity,
          { IIFEs: true, skipComments: true, max: tsMaxLinesPerFn, skipBlankLines: true },
        ],
      },
    },
    {
      ...ignoresBlock,
      files: tsxFiles,
      name: "@bonsai-dev/eslint/complexity-tsx",
      rules: {
        "max-depth": [severity, maxDepth],
        complexity: [severity, tsxComplexity],
        "max-lines": [severity, { max: tsxMaxLines, skipComments: true, skipBlankLines: true }],
        "max-lines-per-function": [
          severity,
          { IIFEs: true, skipComments: true, skipBlankLines: true, max: tsxMaxLinesPerFn },
        ],
      },
    },
  ];

  if (options.directoryFiles !== false) {
    const dirOpts = options.directoryFiles ?? {};
    const dirIgnores = [...baseIgnores, ...(dirOpts.ignores ?? [])];
    const dirIgnoresBlock = dirIgnores.length ? { ignores: dirIgnores } : {};
    const dirSeverity = dirOpts.severity ?? severity;
    const dirMax = dirOpts.max ?? 7;

    configs.push({
      ...dirIgnoresBlock,
      plugins: { "bonsai": bonsaiPlugin },
      name: "@bonsai-dev/eslint/directory-files",
      files: dirOpts.files ?? ["**/*.{ts,tsx,mts,cts}"],
      rules: {
        "bonsai/max-directory-files": [dirSeverity, { max: dirMax }],
      },
    });
  }

  return configs;
}
