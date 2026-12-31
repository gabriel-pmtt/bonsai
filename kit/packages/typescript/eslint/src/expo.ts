// Expo / React Native ESLint preset banning web-only Tailwind classes and raw native wrapper imports.
import type { RestrictedImportPath, RulePreset } from "./types";

import { CLASS_STRINGS } from "./_private/selectors";
import { composeRules } from "./compose";
import { reactRules } from "./react";

const nativeClasses = "/(^|\\s)(hover:|grid(\\s|$)|grid-cols-|space-[xy]-|divide-|leading-\\[[0-9.]+rem\\])/";

/** Returns the Expo / React Native rule preset and local wrapper exception blocks. */
export function expoRules(options?: { apiPackage?: string }) {
  const react = reactRules();
  const apiPackage = options?.apiPackage ?? "@app/api";
  const nativeClassMessage =
    "Breaks on native: no `hover:`, `grid`, `space-*`, `divide-*`, and line heights are ratios (`leading-[1.4]`), never rem.";

  const importMap = {
    expoHaptics: { name: "expo-haptics", message: "Use `haptics` from `@/lib/haptics`." },
    tailwindMerge: {
      name: "tailwind-merge",
      message: "Import `twMerge` from `@/lib/tailwind`: the stock one drops custom sizes like `text-body`.",
    },
    tailwindVariants: {
      allowTypeImports: true,
      name: "tailwind-variants",
      message: "Import `tv` from `@/lib/tailwind`: it carries our twMergeConfig.",
    },
    textInput: {
      name: "react-native",
      importNames: ["TextInput"],
      message: "Use the kit's inputs from `@/components/Inputs` (TextField, TextArea, NumberField…).",
    },
    apiPackage: {
      name: apiPackage,
      allowTypeImports: true,
      message: `Mobile imports only types from \`${apiPackage}\`: a value import bundles server code into the app.`,
    },
    colorScheme: {
      name: "react-native",
      importNames: ["useColorScheme"],
      message: "Read the theme from `useThemePreference().resolvedScheme`: it knows the in-app override.",
    },
  } satisfies Record<string, RestrictedImportPath>;

  type ImportKey = keyof typeof importMap;
  const allKeys = Object.keys(importMap) as ImportKey[];
  const pickExcept = (...dropped: ImportKey[]) =>
    allKeys.filter((k) => !dropped.includes(k)).map((k) => importMap[k]);

  return {
    features: react.features,
    restrictedImportPaths: allKeys.map((k) => importMap[k]),
    syntax: [
      ...react.syntax,
      { message: nativeClassMessage, selector: `${CLASS_STRINGS} Literal[value=${nativeClasses}]` },
      { message: nativeClassMessage, selector: `${CLASS_STRINGS} TemplateElement[value.raw=${nativeClasses}]` },
    ],
    /** Override blocks for files allowed to wrap each restricted import. */
    exceptions: (extraPresets: RulePreset[] = []) => [
      {
        files: ["src/lib/tailwind.ts"],
        rules: composeRules({ restrictedImportPaths: pickExcept("tailwindVariants", "tailwindMerge") }, ...extraPresets),
      },
      {
        files: ["src/lib/haptics.ts"],
        rules: composeRules({ restrictedImportPaths: pickExcept("expoHaptics") }, ...extraPresets),
      },
      {
        files: ["src/components/Inputs/**"],
        rules: composeRules({ restrictedImportPaths: pickExcept("textInput") }, ...extraPresets),
      },
      {
        files: ["src/providers/ThemePreference.tsx"],
        rules: composeRules({ restrictedImportPaths: pickExcept("colorScheme") }, ...extraPresets),
      },
    ],
  };
}
