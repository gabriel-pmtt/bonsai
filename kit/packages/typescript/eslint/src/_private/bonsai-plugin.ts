// Shared internal ESLint plugin object so flat-config blocks referencing `bonsai/*` rules never collide.
import { maxExportedFunctionsRule } from "./max-exported-functions";
import { maxDirectoryFilesRule } from "./directory-files";

export const bonsaiPlugin: { rules: Record<string, unknown> } = {
  rules: {
    "max-directory-files": maxDirectoryFilesRule,
    "max-exported-functions": maxExportedFunctionsRule,
  },
};
