import { defineConfig } from "tsdown";

export default defineConfig({
  dts: false,
  clean: true,
  outDir: "dist",
  format: ["esm"],
  fixedExtension: false,
  entry: {
    "bin/bonsai": "src/bin/bonsai.ts",
  },
});
