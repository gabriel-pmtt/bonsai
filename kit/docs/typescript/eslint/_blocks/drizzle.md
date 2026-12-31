## `drizzleRules()` — Postgres & Drizzle

**Scope:** Outside `packages/db/**` · **Docs:** [drizzle.md](../drizzle/drizzle.md)

| Kind | Rule |
| --- | --- |
| Import | No `drizzle-orm`, `drizzle-orm/*` — Import Drizzle tables, operators, and `sql` from `@app/db`, not `drizzle-orm` directly. |

## `drizzleRules().schema` — Drizzle schema files

**Scope:** `packages/db/src/schema/**` · **Docs:** [drizzle.md](../drizzle/drizzle.md)

| Kind | Rule |
| --- | --- |
| Syntax | Drizzle `timestamp()` columns must pass `{ precision: 3, mode: "date" }`. |

## `drizzleRules().ilike` — Opt-in accent-insensitive search

**Scope:** Opt-in (projects with PostgreSQL `unaccent`) · **Docs:** [drizzle.md](../drizzle/drizzle.md)

| Kind | Rule |
| --- | --- |
| Import | No `@app/db` (`ilike`) — Use `unaccentIlike` from `@app/db` instead of bare `ilike` for accent-insensitive search. |
