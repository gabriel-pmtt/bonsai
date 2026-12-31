// Accent- and case-insensitive SQL `ILIKE` helper for Postgres (requires the `unaccent` extension).
import { type SQLWrapper, sql } from "drizzle-orm";

/** Builds a Postgres `unaccent(column) ILIKE unaccent(pattern)` SQL expression for accent-insensitive search. */
export function unaccentIlike(column: SQLWrapper, pattern: string) {
  return sql`unaccent(${column}) ILIKE unaccent(${pattern})`;
}
