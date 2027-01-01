import { defineConfig } from "tsdown";

export default defineConfig({
  dts: true,
  clean: true,
  outDir: "dist",
  fixedExtension: false,
  format: ["esm", "cjs"],
  entry: {
    index: "src/index.ts",
  },
});
