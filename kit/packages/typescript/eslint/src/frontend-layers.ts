// 3-layer frontend architecture ESLint preset enforcing isolation between screens/app, features, and shared UI/lib.
import type { FrontendLayerConfigPresets, RulePreset } from "./types";

import { composeRules } from "./compose";

/** Returns presets and flat-config blocks enforcing 3-layer frontend boundaries (Layer 1 -> Features -> Shared). */
export function frontendLayerRules(options?: {
  layer1Dirs?: string[];
  layer3Dirs?: string[];
  featuresDir?: string;
}) {
  const layer1Dirs = options?.layer1Dirs ?? ["src/screens", "src/app"];
  const featuresDir = options?.featuresDir ?? "src/features";
  const layer3Dirs = options?.layer3Dirs ?? ["src/components", "src/lib", "src/providers", "src/client"];

  const layer1Paths = layer1Dirs.map(stripSrcPrefix);
  const featuresPath = stripSrcPrefix(featuresDir);
  const layer3Paths = layer3Dirs.map(stripSrcPrefix);
  const layer1Label = formatOrList(layer1Paths);
  const layer3Label = layer3Paths.map((d) => `\`${d}/\``).join(", ");

  const layer1: RulePreset = {
    restrictedImportPatterns: [
      {
        group: [`@/${featuresPath}/*/*`, `**/${featuresPath}/*/*`],
        message: `Import features only through their root \`index.ts\` front door (e.g. \`@/${featuresPath}/orders\`), never internal files.`,
      },
    ],
  };

  const features: RulePreset = {
    restrictedImportPatterns: [
      {
        group: dirPatterns([featuresPath]),
        message: `Features are 100% isolated — never import another feature (or your own barrel \`index.ts\`). Compose multiple features in ${layer1Label}.`,
      },
      {
        group: dirPatterns(layer1Paths),
        message: `Features must not import ${layer1Label}.`,
      },
      {
        caseSensitive: true,
        regex: "^\\.\\.?/(?:.*/)?[A-Z][^/]*/.+",
        message:
          "Import a `PascalCase/` component folder through its `index.ts` front door (e.g. `../OrderList`), never deep-import its internals. Promote shared internals to `_private/` instead.",
      },
    ],
  };

  const layer3: RulePreset = {
    restrictedImportPatterns: [
      {
        group: dirPatterns([featuresPath, ...layer1Paths]),
        message: `Shared base (${layer3Label}) is domain-free — never import ${formatOrList([featuresPath, ...layer1Paths])}.`,
      },
    ],
  };

  const featureIndex: RulePreset = {
    restrictedImportPatterns: [
      {
        group: ["./_private", "./_private/**"],
        message: "A feature's `index.ts` is its public front door — never re-export from `./_private/**`. Promote the piece to the feature root instead.",
      },
    ],
  };

  const nestedPrivate: RulePreset = {
    syntax: [
      {
        selector: "Program",
        message:
          "Keep `_private/` only at the feature root (`features/<domain>/_private/`) or `components/` root — never inside a component folder. Place a component's exclusive files directly inside its `PascalCase/` folder next to its `index.ts`.",
      },
    ],
  };

  const componentsPrivateGlobs = layer3Dirs.flatMap((dir) => {
    const clean = dir.replace(/\/+$/, "");
    if (/(?:^|\/)components$/.test(clean)) return [`${clean}/*/**/_private/**/*.{ts,tsx}`];
    if (/(?:^|\/)client$/.test(clean)) return [`${clean}/components/*/**/_private/**/*.{ts,tsx}`];
    return [];
  });

  return {
    layer1,
    layer3,
    features,
    featureIndex,
    nestedPrivate,
    /** Ready-to-spread ESLint flat config blocks enforcing the 3-layer frontend boundaries. */
    configs: (extraPresets: FrontendLayerConfigPresets = []) => {
      const opts = Array.isArray(extraPresets) ? { shared: extraPresets } : extraPresets;
      const shared = opts.shared ?? [];
      const layer1Extra = opts.layer1 ?? [];
      const featuresExtra = opts.features ?? [];
      const featureIndexExtra = opts.featureIndex ?? [];
      const layer3Extra = opts.layer3 ?? [];

      return [
        {
          files: layer1Dirs.map((d) => `${d}/**/*.{ts,tsx}`),
          rules: composeRules(layer1, ...shared, ...layer1Extra),
        },
        {
          files: [`${featuresDir}/**/*.{ts,tsx}`],
          rules: composeRules(features, ...shared, ...featuresExtra),
        },
        {
          files: [`${featuresDir}/*/index.ts`],
          rules: composeRules(features, featureIndex, ...shared, ...featuresExtra, ...featureIndexExtra),
        },
        {
          files: [`${featuresDir}/*/*/**/_private/**/*.{ts,tsx}`],
          rules: composeRules(features, nestedPrivate, ...shared, ...featuresExtra),
        },
        {
          files: layer3Dirs.map((d) => `${d}/**/*.{ts,tsx}`),
          rules: composeRules(layer3, ...shared, ...layer3Extra),
        },
        ...(componentsPrivateGlobs.length > 0
          ? [
              {
                files: componentsPrivateGlobs,
                rules: composeRules(layer3, nestedPrivate, ...shared, ...layer3Extra),
              },
            ]
          : []),
      ];
    },
  };
}

function stripSrcPrefix(dir: string) {
  return dir.replace(/^(?:.*\/)?src\//, "").replace(/\/+$/, "");
}

function dirPatterns(dirs: string[]) {
  return dirs.flatMap((d) => [`@/${d}`, `@/${d}/**`, `**/${d}`, `**/${d}/**`]);
}

function formatOrList(dirs: string[]) {
  const formatted = dirs.map((d) => `\`${d}/\``);

  if (formatted.length <= 1) return formatted[0] ?? "";

  if (formatted.length === 2) return `${formatted[0]} or ${formatted[1]}`;

  return `${formatted.slice(0, -1).join(", ")}, or ${formatted.at(-1)}`;
}
