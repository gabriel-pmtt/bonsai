// Drizzle ORM preset enforcing centralized db-package imports, `unaccentIlike`, and UTC millisecond timestamps.
import type { RestrictedImportPattern, RestrictedImportPath, RulePreset } from "./types";

/** Returns Drizzle presets (default import boundary, `schema` for schema files, and opt-in `ilike`). */
export function drizzleRules(options?: { dbPackage?: string }) {
  const dbPackage = options?.dbPackage ?? "@app/db";

  const drizzleOrmPattern: RestrictedImportPattern = {
    group: ["drizzle-orm", "drizzle-orm/*"],
    message: `Import Drizzle tables, operators, and \`sql\` from \`${dbPackage}\`, not \`drizzle-orm\` directly.`,
  };

  const ilikePath: RestrictedImportPath = {
    name: dbPackage,
    importNames: ["ilike"],
    message: `Use \`unaccentIlike\` from \`${dbPackage}\` instead of bare \`ilike\` for accent-insensitive search.`,
  };

  const ilike: RulePreset = {
    restrictedImportPaths: [ilikePath],
  };

  const schema: RulePreset = {
    syntax: [
      {
        message: 'Drizzle `timestamp()` columns must pass `{ precision: 3, mode: "date" }`.',
        selector:
          "CallExpression[callee.name='timestamp']:not(:has(> ObjectExpression:has(> Property[key.name='precision'][value.value=3]):has(> Property[key.name='mode'][value.value='date'])))",
      },
    ],
  };

  return {
    /** Opt-in composable preset for projects with PostgreSQL `unaccent` enabled that want to ban bare `ilike`. */
    ilike,
    /** Apply to `packages/db/src/schema/**` to enforce timestamp precision & mode. */
    schema,
    /** Raw `RestrictedImportPath` entry behind `ilike` (prefer `ilike` with `composeRules` / `.configs()`). */
    ilikePath,
    drizzleOrmPattern,
    /** Apply outside `packages/db/**` to force imports through `dbPackage`. */
    restrictedImportPatterns: [drizzleOrmPattern],
  };
}
