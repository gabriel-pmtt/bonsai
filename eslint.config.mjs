import { perfectionistConfig, composeRules, coreRules } from "@bonsai-dev/eslint";
import tseslint from "typescript-eslint";

const core = coreRules();

const packageIndexGuard = {
  restrictedImportPatterns: [
    {
      group: ["./_private", "./_private/**"],
      message: "Package `src/index.ts` is the public front door — never re-export from `./_private/**`.",
    },
  ],
};

export default tseslint.config(
  {
    ignores: [
      "**/dist/**",
      "**/node_modules/**",
      "kit/packages/cli/agents/**",
      "kit/packages/cli/docs/**",
    ],
  },
  {
    files: ["**/*.{ts,mts}"],
    rules: composeRules(core),
    languageOptions: {
      parser: tseslint.parser,
    },
    plugins: {
      "@typescript-eslint": tseslint.plugin,
    },
  },
  ...perfectionistConfig(),
  {
    rules: composeRules(core, packageIndexGuard),
    files: ["kit/packages/typescript/*/src/index.ts"],
  },
);
