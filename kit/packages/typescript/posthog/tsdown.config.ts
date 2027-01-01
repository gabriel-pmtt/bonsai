import { defineConfig } from "tsdown";

export default defineConfig([
  {
    dts: true,
    clean: true,
    outDir: "dist",
    format: ["esm"],
    fixedExtension: false,
    entry: {
      index: "src/index.ts",
      "node/index": "src/node/index.ts",
      "expo/index": "src/expo/index.ts",
    },
  },
  {
    dts: false,
    clean: false,
    outDir: "dist",
    format: ["esm"],
    fixedExtension: false,
    entry: {
      "bin/posthog-triage": "src/bin/cli.ts",
    },
  },
]);
