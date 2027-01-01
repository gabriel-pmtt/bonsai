import { defineConfig } from "tsdown";

export default defineConfig({
  dts: true,
  clean: true,
  outDir: "dist",
  fixedExtension: false,
  format: ["esm", "cjs"],
  entry: {
    index: "src/index.ts",
    "zod/index": "src/zod/index.ts",
    "utils/index": "src/utils/index.ts",
    "result/index": "src/result/index.ts",
  },
});
