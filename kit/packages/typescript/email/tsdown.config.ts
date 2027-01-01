import { defineConfig } from "tsdown";

export default defineConfig({
  dts: true,
  clean: true,
  outDir: "dist",
  format: ["esm"],
  fixedExtension: false,
  entry: {
    index: "src/index.ts",
    "ses/index": "src/ses/index.ts",
    "react/index": "src/react/index.ts",
  },
});
