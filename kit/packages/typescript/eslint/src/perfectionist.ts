// Opt-in ESLint flat-config preset wrapping `eslint-plugin-perfectionist` with line-length sorting
// downgraded to warnings, keeping `sort-modules` off so it never conflicts with `coreRules()`.
import perfectionist from "eslint-plugin-perfectionist";

type PerfectionistOptions = {
  /** Severity for all perfectionist rules. Defaults to `"warn"`. */
  severity?: "error" | "warn";
};

/**
 * Returns an opt-in ESLint flat config array that applies `perfectionist`'s `recommended-line-length`
 * preset with `sort-objects` ordered by ascending line length, and `sort-variable-declarations` +
 * `sort-modules` disabled (so module exports stay at the top per `coreRules()`).
 */
export function perfectionistConfig(options: PerfectionistOptions = {}) {
  const severity = options.severity ?? "warn";
  const base = perfectionist.configs["recommended-line-length"];
  const baseRules = base.rules ?? {};

  const rules = Object.fromEntries(
    Object.entries(baseRules).map(([key, value]) => [
      key,
      Array.isArray(value) ? [severity, ...value.slice(1)] : severity,
    ]),
  );

  return [
    {
      name: "@bonsai-dev/eslint/perfectionist",
      plugins: { perfectionist: perfectionist as unknown as Record<string, unknown> },
      rules: {
        ...rules,
        "perfectionist/sort-modules": "off",
        "perfectionist/sort-variable-declarations": "off",
        "perfectionist/sort-objects": [severity, { order: "asc", type: "line-length" }],
      } as Record<string, unknown>,
    },
  ];
}
