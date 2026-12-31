import { defineConfig } from "tsdown";

export default defineConfig({
  dts: false,
  clean: true,
  outDir: "dist",
  format: ["esm"],
  entry: {
    "bin/bonsai": "src/bin/bonsai.ts",
  },
});
