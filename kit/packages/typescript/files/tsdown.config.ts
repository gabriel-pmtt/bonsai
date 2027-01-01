import { defineConfig } from "tsdown";

export default defineConfig({
  dts: true,
  clean: true,
  outDir: "dist",
  format: ["esm"],
  fixedExtension: false,
  entry: {
    index: "src/index.ts",
    "server/index": "src/server/index.ts",
    "client/index": "src/client/index.ts",
  },
});
