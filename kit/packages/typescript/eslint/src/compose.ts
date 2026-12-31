// Helper for merging multiple `RulePreset` objects into a single ESLint `rules` map.
import type { RestrictedImportPattern, RestrictedImportPath, SyntaxSelector, RulePreset } from "./types";

/** Merges multiple presets into a single ESLint `rules` object without clobbering syntax or restricted-import lists. */
export function composeRules(...presets: RulePreset[]) {
  const merged: Record<string, unknown> = {};
  const syntax: SyntaxSelector[] = [];
  const paths: RestrictedImportPath[] = [];
  const patterns: RestrictedImportPattern[] = [];

  for (const preset of presets) {
    if (preset.rules) Object.assign(merged, preset.rules);
    if (preset.syntax) syntax.push(...preset.syntax);
    if (preset.restrictedImportPaths) paths.push(...preset.restrictedImportPaths);
    if (preset.restrictedImportPatterns) patterns.push(...preset.restrictedImportPatterns);
  }

  if (syntax.length > 0) {
    merged["no-restricted-syntax"] = ["error", ...syntax];
  }

  if (paths.length > 0 || patterns.length > 0) {
    merged["@typescript-eslint/no-restricted-imports"] = [
      "error",
      {
        ...(paths.length > 0 ? { paths } : {}),
        ...(patterns.length > 0 ? { patterns } : {}),
      },
    ];
  }

  return merged;
}
