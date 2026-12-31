// Generates the ESLint reference catalog and its conditional include blocks from `@bonsai-dev/eslint`.
// Runs automatically during the `@bonsai-dev/eslint` build and via `pnpm docs:eslint`.

import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";

import type {
  RestrictedImportPattern,
  RestrictedImportPath,
  RulePreset,
} from "../kit/packages/typescript/eslint/src/types.ts";

import {
  perfectionistConfig,
  frontendLayerRules,
  complexityConfig,
  drizzleRules,
  serverRules,
  reactRules,
  redisRules,
  coreRules,
  expoRules,
  webRules,
} from "../kit/packages/typescript/eslint/dist/index.js";

type Section = {
  extraRows?: { detail: string; kind: string }[];
  docs?: { label: string; path: string }[];
  skipMessages?: Set<string>;
  exceptions?: string[];
  preset: RulePreset;
  notes?: string[];
  scope?: string;
  title: string;
};

type BlockGroup = {
  sections: Section[];
  when?: string;
  file: string;
};

function describePreset(section: Section) {
  const rows: { detail: string; kind: string }[] = [...(section.extraRows ?? [])];
  const seen = new Set<string>(section.skipMessages ?? []);

  for (const [ruleName, config] of Object.entries(section.preset.rules ?? {})) {
    rows.push({ kind: "Rule", detail: `\`${ruleName}\`: \`${JSON.stringify(config)}\`` });
  }

  for (const item of section.preset.syntax ?? []) {
    if (seen.has(item.message)) continue;
    seen.add(item.message);
    rows.push({ kind: "Syntax", detail: item.message });
  }

  for (const item of section.preset.restrictedImportPaths ?? []) {
    rows.push({ kind: "Import", detail: formatImportPath(item) });
  }

  for (const item of section.preset.restrictedImportPatterns ?? []) {
    rows.push({ kind: "Import", detail: formatImportPattern(item) });
  }

  return rows;
}

function formatImportPath(item: RestrictedImportPath) {
  const target = item.importNames?.length
    ? `\`${item.name}\` (${item.importNames.map((n) => `\`${n}\``).join(", ")})`
    : `\`${item.name}\``;
  const typeNote = item.allowTypeImports ? " *(type imports allowed)*" : "";
  return `No ${target}${typeNote} — ${item.message}`;
}

function formatImportPattern(item: RestrictedImportPattern) {
  const target = "group" in item ? item.group.map((g) => `\`${g}\``).join(", ") : `\`/${item.regex}/\``;
  const typeNote = item.allowTypeImports ? " *(type imports allowed)*" : "";
  return `No ${target}${typeNote} — ${item.message}`;
}

function renderSection(section: Section) {
  const rows = describePreset(section);
  const lines = [`## ${section.title}`];
  const meta: string[] = [];
  if (section.scope) meta.push(`**Scope:** ${section.scope}`);
  if (section.docs?.length) {
    meta.push(`**Docs:** ${section.docs.map((d) => `[${d.label}](${d.path})`).join(" · ")}`);
  }
  if (meta.length) lines.push("", meta.join(" · "));
  lines.push("", "| Kind | Rule |", "| --- | --- |");
  for (const row of rows) {
    lines.push(`| ${row.kind} | ${row.detail.replace(/\|/g, "\\|")} |`);
  }
  if (section.exceptions?.length) {
    lines.push("", `**Wrapper exceptions:** ${section.exceptions.map((f) => `\`${f}\``).join(", ")}`);
  }
  if (section.notes?.length) {
    lines.push("", ...section.notes);
  }
  return lines.join("\n");
}

type ComplexityRules = {
  "max-lines-per-function": [string, { skipBlankLines: boolean; skipComments: boolean; IIFEs: boolean; max: number; }];
  "max-lines": [string, { skipBlankLines: boolean; skipComments: boolean; max: number; }];
  "max-depth": [string, number];
  complexity: [string, number];
};

function extractPerfectionistOverrides() {
  const [block] = perfectionistConfig();
  const plugin = block?.plugins?.perfectionist as
    | { configs?: Record<string, { rules?: Record<string, unknown> }> }
    | undefined;
  const baseRules = plugin?.configs?.["recommended-line-length"]?.rules ?? {};
  const overrides: Record<string, unknown> = {};

  for (const [ruleName, value] of Object.entries(block?.rules ?? {})) {
    const baseValue = baseRules[ruleName];
    const downgraded =
      baseValue === undefined ? undefined : Array.isArray(baseValue) ? ["warn", ...baseValue.slice(1)] : "warn";
    if (JSON.stringify(value) !== JSON.stringify(downgraded)) {
      overrides[ruleName] = value;
    }
  }

  return overrides;
}

const core = coreRules();
const perfectionistOverrides = extractPerfectionistOverrides();
const [complexityTsBlock, complexityTsxBlock, directoryFilesBlock] = complexityConfig();
if (!complexityTsBlock || !complexityTsxBlock || !directoryFilesBlock) {
  throw new Error("complexityConfig() must return .ts, .tsx, and directory-files config blocks");
}
const directoryFilesRules = directoryFilesBlock.rules as {
  "bonsai/max-directory-files": [string, { max: number }];
};
const complexityTs = complexityTsBlock.rules as ComplexityRules;
const complexityTsx = complexityTsxBlock.rules as ComplexityRules;
const drizzle = drizzleRules();
const redis = redisRules();
const server = serverRules();
const serverConfigs = server.configs();
const useCaseMaxExportedFns = serverConfigs.find(
  (c) => "bonsai/max-exported-functions" in c.rules && c.files.some((f) => f.includes("use-cases")),
)?.rules["bonsai/max-exported-functions"];
const domainMaxExportedFns = serverConfigs.find(
  (c) => "bonsai/max-exported-functions" in c.rules && c.files.some((f) => f.includes("domains")),
)?.rules["bonsai/max-exported-functions"];
if (!useCaseMaxExportedFns || !domainMaxExportedFns) {
  throw new Error("serverRules().configs() must include bonsai/max-exported-functions for use-cases and domains");
}
const frontendLayers = frontendLayerRules();
const react = reactRules();
const web = webRules();
const expo = expoRules();

const reactMessages = new Set((react.syntax ?? []).map((s) => s.message));

// Relative doc links are resolved from the generated ESLint catalog directory (where conditional blocks are composed).
const groups: BlockGroup[] = [
  {
    file: "core.md",
    sections: [
      {
        preset: core,
        scope: "All packages and apps",
        title: "`coreRules()` — TypeScript & conventions",
        docs: [
          { label: "core/conventions.md", path: "../../core/conventions.md" },
          { path: "../conventions.md", label: "typescript/conventions.md" },
        ],
      },
      {
        scope: "All packages and apps (opt-in)",
        title: "`perfectionistConfig()` — Sorting (opt-in)",
        preset: {
          rules: perfectionistOverrides,
        },
        docs: [{ path: "../conventions.md", label: "typescript/conventions.md" }],
        extraRows: [
          {
            kind: "Preset",
            detail: '`perfectionist.configs["recommended-line-length"]` (all rules downgraded to `"warn"`)',
          },
        ],
      },
      {
        preset: {},
        scope: "All packages and apps (`**/*.ts`, `**/*.tsx`)",
        title: "`complexityConfig()` — File, function & directory size, nesting depth & complexity",
        docs: [
          { label: "core/conventions.md", path: "../../core/conventions.md" },
          { path: "../conventions.md", label: "typescript/conventions.md" },
        ],
        notes: [
          'Spread `...complexityConfig()` directly into any `eslint.config.js` alongside `composeRules(...)`, `...frontend.configs(...)`, or `...server.configs(...)` (it sets distinct built-in and `bonsai` plugin rules, so it never clobbers restricted-import or restricted-syntax blocks). Pass options such as `complexityConfig({ ignores: ["**/*.test.ts", "**/schema/**"], directoryFiles: { max: 8, ignores: ["src/components/*"] } })` to override globs, ignores, or thresholds:',
          "",
          "```js",
          'import { complexityConfig, composeRules, coreRules } from "@bonsai-dev/eslint";',
          "",
          "export default [",
          "  // ...parser and layer configs",
          "  ...complexityConfig(),",
          "];",
          "```",
        ],
        extraRows: [
          {
            kind: "Rule (`.ts`, `.tsx`)",
            detail: `\`max-depth\`: \`${JSON.stringify(complexityTs["max-depth"])}\` — caps nested control-flow blocks to keep logic flat via early returns and helper extraction.`,
          },
          {
            kind: "Rule (`.ts`, `.tsx`)",
            detail: `\`bonsai/max-directory-files\`: \`${JSON.stringify(directoryFilesRules["bonsai/max-directory-files"])}\` — caps direct source files per directory (excluding \`index.*\`, \`*.test.*\`, \`*.spec.*\`, \`*.stories.*\`, \`*.d.ts\`), reported once on the directory's anchor file to trigger grouping cohesive families into \`kebab-case/\` subfolders. Configure or exempt folders via \`directoryFiles: { max, ignores, severity }\` without disabling \`max-lines\` there (or \`directoryFiles: false\` to disable).`,
          },
          {
            kind: "Rule (`.ts`)",
            detail: `\`complexity\`: \`${JSON.stringify(complexityTs.complexity)}\` — caps cyclomatic complexity in logic, API modules, domains, use-cases, hooks, and helpers.`,
          },
          {
            kind: "Rule (`.ts`)",
            detail: `\`max-lines\`: \`${JSON.stringify(complexityTs["max-lines"])}\` — caps non-blank, non-comment lines per file to trigger promoting large modules into a colocated folder with an \`index.ts\` front door.`,
          },
          {
            kind: "Rule (`.ts`)",
            detail: `\`max-lines-per-function\`: \`${JSON.stringify(complexityTs["max-lines-per-function"])}\` — caps non-blank, non-comment lines per function (including IIFEs) to encourage top-down orchestration.`,
          },
          {
            kind: "Rule (`.tsx`)",
            detail: `\`complexity\`: \`${JSON.stringify(complexityTsx.complexity)}\` — caps cyclomatic complexity in React components, screens, and features.`,
          },
          {
            kind: "Rule (`.tsx`)",
            detail: `\`max-lines\`: \`${JSON.stringify(complexityTsx["max-lines"])}\` — caps non-blank, non-comment lines per file to trigger promoting large components into a colocated \`PascalCase/\` folder with an \`index.ts\` front door.`,
          },
          {
            kind: "Rule (`.tsx`)",
            detail: `\`max-lines-per-function\`: \`${JSON.stringify(complexityTsx["max-lines-per-function"])}\` — caps non-blank, non-comment lines per component/function (including IIFEs) to encourage extracting sibling regions, stateful wrappers, and async bodies.`,
          },
        ],
      },
    ],
  },
  {
    file: "drizzle.md",
    when: "docs/typescript/drizzle",
    sections: [
      {
        scope: "Outside `packages/db/**`",
        title: "`drizzleRules()` — Postgres & Drizzle",
        docs: [{ label: "drizzle.md", path: "../drizzle/drizzle.md" }],
        preset: {
          restrictedImportPatterns: drizzle.restrictedImportPatterns,
        },
      },
      {
        preset: drizzle.schema,
        scope: "`packages/db/src/schema/**`",
        title: "`drizzleRules().schema` — Drizzle schema files",
        docs: [{ label: "drizzle.md", path: "../drizzle/drizzle.md" }],
      },
      {
        preset: drizzle.ilike,
        scope: "Opt-in (projects with PostgreSQL `unaccent`)",
        docs: [{ label: "drizzle.md", path: "../drizzle/drizzle.md" }],
        title: "`drizzleRules().ilike` — Opt-in accent-insensitive search",
      },
    ],
  },
  {
    file: "redis.md",
    when: "docs/typescript/redis",
    sections: [
      {
        preset: redis,
        title: "`redisRules()` — Upstash Redis",
        scope: "Server / API packages using Redis",
        docs: [{ path: "../redis/redis.md", label: "typescript/redis/redis.md" }],
      },
    ],
  },
  {
    file: "server.md",
    when: "docs/typescript/node/architecture.md",
    sections: [
      {
        title: "`serverRules()` — 3-layer Modular Monolith boundaries",
        scope: "`src/routers/**`, `src/use-cases/**`, `src/domains/**`, `src/cross-reads/**`",
        docs: [{ path: "../node/architecture.md", label: "typescript/node/architecture.md" }],
        extraRows: [
          {
            kind: "Rule (`use-cases/`)",
            detail: `\`bonsai/max-exported-functions\`: \`${JSON.stringify(useCaseMaxExportedFns)}\` — strictly 1 exported use-case function per file (excluding \`index.ts\`, \`_private/**\`, \`*.test.ts\`).`,
          },
          {
            kind: "Rule (`domains/`, `cross-reads/`)",
            detail: `\`bonsai/max-exported-functions\`: \`${JSON.stringify(domainMaxExportedFns)}\` — max 2 exported functions per file (allows sequential phases of 1 operation; blocks bundling multiple operations; excluding \`index.ts\`, \`_private/**\`, \`*.test.ts\`).`,
          },
        ],
        preset: {
          syntax: [...(server.nestedPrivate.syntax ?? []), ...(server.crossReads.syntax ?? [])],
          restrictedImportPaths: [
            ...(server.entryLayer.restrictedImportPaths ?? []),
            ...(server.useCases.restrictedImportPaths ?? []),
          ],
          restrictedImportPatterns: [
            ...(server.entryLayer.restrictedImportPatterns ?? []),
            ...(server.useCases.restrictedImportPatterns ?? []),
            ...(server.domains.restrictedImportPatterns ?? []),
            ...(server.domainIndex.restrictedImportPatterns ?? []),
            ...(server.crossReads.restrictedImportPatterns ?? []),
          ],
        },
      },
    ],
  },
  {
    file: "react.md",
    when: "docs/typescript/react",
    sections: [
      {
        title: "`frontendLayerRules()` — 3-layer frontend boundaries",
        docs: [{ path: "../react/architecture.md", label: "typescript/react/architecture.md" }],
        scope:
          "`src/screens/**`, `src/app/**`, `src/features/**`, `src/components/**`, `src/lib/**`, `src/providers/**`, `src/client/**`",
        preset: {
          syntax: [...(frontendLayers.nestedPrivate.syntax ?? [])],
          restrictedImportPatterns: [
            ...(frontendLayers.layer1.restrictedImportPatterns ?? []),
            ...(frontendLayers.features.restrictedImportPatterns ?? []),
            ...(frontendLayers.featureIndex.restrictedImportPatterns ?? []),
            ...(frontendLayers.layer3.restrictedImportPatterns ?? []),
          ],
        },
      },
      {
        preset: { syntax: react.syntax },
        scope: "All React code (`apps/web`, `apps/mobile`)",
        title: "`reactRules()` — Shared React (web & mobile)",
        docs: [{ path: "../react/conventions.md", label: "typescript/react/conventions.md" }],
      },
      {
        preset: react.features,
        scope: "`src/features/**` (web & mobile)",
        title: "`reactRules().features` — Feature folders",
        docs: [{ path: "../react/architecture.md", label: "typescript/react/architecture.md" }],
      },
    ],
  },
  {
    file: "web.md",
    when: "docs/typescript/tanstack-start",
    sections: [
      {
        scope: "`apps/web/**`",
        skipMessages: reactMessages,
        exceptions: web.exceptions().flatMap((e) => e.files),
        title: "`webRules()` — Web additions (on top of `reactRules`)",
        preset: {
          syntax: web.syntax,
          restrictedImportPaths: web.restrictedImportPaths,
        },
        docs: [
          { path: "../tanstack-start/architecture.md", label: "typescript/tanstack-start/architecture.md" },
          { path: "../react/conventions.md", label: "typescript/react/conventions.md" },
        ],
      },
      {
        preset: web.rawControls,
        scope: "Opt-in (`apps/web/src/features/**`)",
        title: "`webRules().rawControls` — Opt-in raw HTML controls",
        docs: [{ path: "../react/conventions.md", label: "typescript/react/conventions.md" }],
      },
    ],
  },
  {
    file: "expo.md",
    when: "docs/typescript/expo",
    sections: [
      {
        scope: "`apps/mobile/**`",
        skipMessages: reactMessages,
        exceptions: expo.exceptions().flatMap((e) => e.files),
        title: "`expoRules()` — Mobile additions (on top of `reactRules`)",
        docs: [{ path: "../expo/architecture.md", label: "typescript/expo/architecture.md" }],
        preset: {
          syntax: expo.syntax,
          restrictedImportPaths: expo.restrictedImportPaths,
        },
      },
    ],
  },
];

const outDir = resolve(import.meta.dirname, "..", "kit", "docs", "typescript", "eslint");
const blocksDir = resolve(outDir, "_blocks");
rmSync(blocksDir, { force: true, recursive: true });
mkdirSync(blocksDir, { recursive: true });

for (const group of groups) {
  const blockContent = `${group.sections.map(renderSection).join("\n\n")}\n`;
  writeFileSync(resolve(blocksDir, group.file), blockContent, "utf8");
}

const includes = groups.map((group) =>
  group.when
    ? `<!-- @include ./_blocks/${group.file} when ${group.when} -->`
    : `<!-- @include ./_blocks/${group.file} -->`,
);

const entryContent = [
  "# ESLint Rules Catalog",
  "",
  "> **Auto-generated** from `@bonsai-dev/eslint`. Do not edit by hand.",
  "",
  "## Composing Flat Configs Safely",
  "",
  "In ESLint flat config, a later block that sets `@typescript-eslint/no-restricted-imports` or `no-restricted-syntax` **silently replaces** those rules from earlier blocks for matching files. Never add a follow-up `composeRules(...)` block after `...frontend.configs(...)` or `...server.configs(...)` for overlapping files — pass shared and per-layer presets into `.configs({ shared, ... })` instead:",
  "",
  "```js",
  "// ❌ Overwrites layer boundaries (`frontend.features`, `frontend.featureIndex`, `drizzle`) on `src/features/**`",
  "...frontend.configs([core, web, drizzle]),",
  '{ files: ["src/features/**/*.{ts,tsx}"], rules: composeRules(core, web, web.features) },',
  "",
  "// ✅ Preserves all 3-layer boundaries and merges per-layer presets safely",
  "...frontend.configs({",
  "  shared: [core, web, drizzle],",
  "  features: [web.features, web.rawControls],",
  "}),",
  "```",
  "",
  "The same `{ shared, entryLayer, useCases, domains, domainIndex, crossReads }` object form works on `serverRules().configs(...)`.",
  "",
  ...includes.flatMap((inc, i) => (i === 0 ? [inc] : ["", inc])),
  "",
].join("\n");

const entryPath = resolve(outDir, "eslint.md");
writeFileSync(entryPath, entryContent, "utf8");
const totalSections = groups.reduce((acc, g) => acc + g.sections.length, 0);
console.log(`Generated ${entryPath} (${groups.length} blocks, ${totalSections} sections)`);
