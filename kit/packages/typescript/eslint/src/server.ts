// 3-layer Modular Monolith ESLint preset enforcing boundaries between routers, use-cases, isolated domains, and read-only cross-reads.
import type { ServerLayerConfigPresets, RulePreset } from "./types";

import { bonsaiPlugin } from "./_private/bonsai-plugin";
import { composeRules } from "./compose";

/** Returns presets and flat-config blocks enforcing 3-layer server boundaries (entry -> use-cases -> domains / cross-reads). */
export function serverRules(options?: {
  crossReadsDir?: string;
  entryDirs?: string[];
  useCasesDir?: string;
  domainsDir?: string;
  dbPackage?: string;
}) {
  const dbPackage = options?.dbPackage ?? "@app/db";
  const entryDirs = options?.entryDirs ?? ["src/routers"];
  const useCasesDir = options?.useCasesDir ?? "src/use-cases";
  const domainsDir = options?.domainsDir ?? "src/domains";
  const crossReadsDir = options?.crossReadsDir ?? "src/cross-reads";

  const entryPaths = entryDirs.map(stripSrcPrefix);
  const useCasesPath = stripSrcPrefix(useCasesDir);
  const domainsPath = stripSrcPrefix(domainsDir);
  const crossReadsPath = stripSrcPrefix(crossReadsDir);
  const entryLabel = formatDirList(entryPaths);

  const entryLayer: RulePreset = {
    restrictedImportPatterns: [
      {
        group: dirPatterns([domainsPath]),
        message: `Entry layer calls \`${useCasesPath}/\` only — never import \`${domainsPath}/\` directly.`,
      },
      {
        group: dirPatterns([crossReadsPath]),
        message: `Entry layer calls \`${useCasesPath}/\` only — never import \`${crossReadsPath}/\` directly.`,
      },
    ],
    restrictedImportPaths: [
      {
        name: dbPackage,
        allowTypeImports: true,
        message: `Entry layer must not import runtime values from \`${dbPackage}\`: move DB access into a domain.`,
      },
      {
        name: `${dbPackage}/client`,
        message: `Entry layer must not import \`${dbPackage}/client\`: use \`ctx.db\` through a use-case.`,
      },
    ],
  };

  const useCases: RulePreset = {
    restrictedImportPaths: [
      {
        name: dbPackage,
        allowTypeImports: true,
        message: `Use cases orchestrate domains with zero SQL — only \`import type\` from \`${dbPackage}\`.`,
      },
      {
        name: `${dbPackage}/client`,
        message: `Use cases must not import \`${dbPackage}/client\`: receive \`db\` / \`tx\` from the entry layer.`,
      },
    ],
    restrictedImportPatterns: [
      {
        group: [`@/${domainsPath}/*/*`, `**/${domainsPath}/*/*`],
        message: `Import domains only through their \`index.ts\` front door (e.g. \`../${domainsPath}/orders\`), never domain internals.`,
      },
      {
        group: dirPatterns(entryPaths),
        message: `Use cases must not import the entry layer (${entryLabel}).`,
      },
    ],
  };

  const domains: RulePreset = {
    restrictedImportPatterns: [
      {
        group: dirPatterns([domainsPath]),
        message: "Domains are 100% isolated — never import another domain. Compose multiple domains in a use-case.",
      },
      {
        group: dirPatterns([crossReadsPath]),
        message: `Domains are isolated and must never import \`${crossReadsPath}/\`. Compose cross-domain reads in \`${useCasesPath}/\`.`,
      },
      {
        group: dirPatterns([useCasesPath]),
        message: `Domains are isolated and must never import \`${useCasesPath}/\`.`,
      },
      {
        group: dirPatterns(entryPaths),
        message: `Domains are isolated and must never import the entry layer (${entryLabel}).`,
      },
    ],
  };

  const crossReads: RulePreset = {
    syntax: [
      {
        message: `\`${crossReadsPath}/\` is strictly read-only — never call \`.insert()\`, \`.update()\`, or \`.delete()\`.`,
        selector:
          "CallExpression:matches([callee.object.name=/^(?:db|tx)$|Db$/], [callee.object.property.name=/^(?:db|tx)$|Db$/])[callee.property.name=/^(insert|update|delete)$/]",
      },
    ],
    restrictedImportPatterns: [
      {
        group: dirPatterns([domainsPath]),
        message: `\`${crossReadsPath}/\` must not import \`${domainsPath}/\` — compose domains and cross-reads in \`${useCasesPath}/\`.`,
      },
      {
        group: dirPatterns([useCasesPath]),
        message: `\`${crossReadsPath}/\` must never import \`${useCasesPath}/\`.`,
      },
      {
        group: dirPatterns(entryPaths),
        message: `\`${crossReadsPath}/\` must never import the entry layer (${entryLabel}).`,
      },
    ],
  };

  const domainIndex: RulePreset = {
    restrictedImportPatterns: [
      {
        group: ["./_private", "./_private/**"],
        message: "A domain's `index.ts` is its public front door — never re-export from `./_private/**`.",
      },
    ],
  };

  const nestedPrivate: RulePreset = {
    syntax: [
      {
        selector: "Program",
        message:
          "Keep `_private/` only at the domain root (`domains/<domain>/_private/`). Place an operation's exclusive helpers directly inside its subfolder next to its `index.ts`.",
      },
    ],
  };

  return {
    domains,
    useCases,
    crossReads,
    entryLayer,
    domainIndex,
    nestedPrivate,
    /** Ready-to-spread ESLint flat config blocks enforcing the 3-layer backend boundaries. */
    configs: (extraPresets: ServerLayerConfigPresets = []) => {
      const opts = Array.isArray(extraPresets) ? { shared: extraPresets } : extraPresets;
      const shared = opts.shared ?? [];
      const entryExtra = opts.entryLayer ?? [];
      const useCasesExtra = opts.useCases ?? [];
      const domainsExtra = opts.domains ?? [];
      const domainIndexExtra = opts.domainIndex ?? [];
      const crossReadsExtra = opts.crossReads ?? [];

      const blocks: {
        plugins?: Record<string, unknown>;
        rules: Record<string, unknown>;
        ignores?: string[];
        files: string[];
      }[] = [
        {
          files: entryDirs.map((d) => `${d}/**/*.ts`),
          rules: composeRules(entryLayer, ...shared, ...entryExtra),
        },
        {
          files: [`${useCasesDir}/**/*.ts`],
          rules: composeRules(useCases, ...shared, ...useCasesExtra),
        },
        {
          files: [`${domainsDir}/**/*.ts`],
          rules: composeRules(domains, ...shared, ...domainsExtra),
        },
        {
          files: [`${domainsDir}/*/index.ts`],
          rules: composeRules(domains, domainIndex, ...shared, ...domainsExtra, ...domainIndexExtra),
        },
        {
          files: [`${domainsDir}/*/*/**/_private/**/*.ts`],
          rules: composeRules(domains, nestedPrivate, ...shared, ...domainsExtra),
        },
        {
          files: [`${crossReadsDir}/**/*.ts`],
          rules: composeRules(crossReads, ...shared, ...crossReadsExtra),
        },
        {
          files: [`${useCasesDir}/**/*.ts`],
          plugins: { "bonsai": bonsaiPlugin },
          ignores: ["**/index.ts", "**/_private/**", "**/*.test.ts"],
          rules: {
            "bonsai/max-exported-functions": ["error", { max: 1 }],
          },
        },
        {
          plugins: { "bonsai": bonsaiPlugin },
          ignores: ["**/index.ts", "**/_private/**", "**/*.test.ts"],
          files: [`${domainsDir}/**/*.ts`, `${crossReadsDir}/**/*.ts`],
          rules: {
            "bonsai/max-exported-functions": ["error", { max: 2 }],
          },
        },
      ];

      return blocks;
    },
  };
}

function stripSrcPrefix(dir: string) {
  return dir.replace(/^(?:.*\/)?src\//, "").replace(/\/+$/, "");
}

function dirPatterns(dirs: string[]) {
  return dirs.flatMap((d) => [`@/${d}`, `@/${d}/**`, `**/${d}`, `**/${d}/**`]);
}

function formatDirList(dirs: string[]) {
  return dirs.map((d) => `\`${d}/\``).join(", ");
}
