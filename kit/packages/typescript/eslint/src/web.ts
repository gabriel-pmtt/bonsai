// Web React ESLint preset enforcing local Tailwind wrappers on top of `reactRules()`.
import type { RestrictedImportPath, RulePreset } from "./types";

import { composeRules } from "./compose";
import { reactRules } from "./react";

/** Returns the Web React rule preset and local wrapper exception blocks. */
export function webRules() {
  const react = reactRules();

  const restrictedImportPaths: RestrictedImportPath[] = [
    {
      name: "tailwind-merge",
      message: "Import `twMerge` from `@/lib/tailwind`: the stock one drops custom sizes like `text-body`.",
    },
    {
      allowTypeImports: true,
      name: "tailwind-variants",
      message: "Import `tv` from `@/lib/tailwind`: it carries our twMergeConfig.",
    },
  ];

  const rawControls: RulePreset = {
    syntax: [
      {
        selector: "JSXOpeningElement[name.name=/^(input|select)$/]",
        message: "Use the kit primitives in `@/client/components/` (`TextInput`, …) instead of raw `<input>` or `<select>`.",
      },
    ],
  };

  return {
    rawControls,
    syntax: react.syntax,
    restrictedImportPaths,
    features: react.features,
    /** Override blocks for files allowed to wrap restricted imports (`src/lib/tailwind.ts`). */
    exceptions: (extraPresets: RulePreset[] = []) => [
      {
        files: ["src/lib/tailwind.ts"],
        rules: {
          "@typescript-eslint/no-restricted-imports": "off",
          ...composeRules(...extraPresets),
        },
      },
    ],
  };
}
