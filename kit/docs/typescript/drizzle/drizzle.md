# Drizzle ORM (`packages/db`)

Drizzle + Node Postgres conventions on top of [database/postgres/postgres.md](../../database/postgres/postgres.md).

## 1. Schema layout & package boundary

- Define each domain schema in `packages/db/src/schema/<domain>.ts` with `export const <domain> = pgSchema("<domain>")` (exported so `drizzle-kit` emits `CREATE SCHEMA`), and expose all tables grouped under a `tables` namespace from `@app/db` (`tables.<schema>.<table>`, e.g. `tables.orders.order`).
- **Timestamps `[ESLint]`:** `created_at` / `updated_at` use `timestamp({ precision: 3, mode: "date" }).notNull().defaultNow()`.
- **`@app/db` vs `@app/db/client`:** `@app/db` is driver-free (schema, operators, `sql`, `Db`, `isUniqueViolation`, `unaccentIlike`). `@app/db/client` creates the `pg` `Pool` and `db` instance — server-only, never imported into browser or mobile bundles. Always attach `pool.on("error", ...)` on `pg.Pool` so idle connection drops do not crash Node.
- **Kit helpers (`@bonsai-dev/drizzle`, re-exported by `@app/db`):**
  - Translate expected uniqueness conflicts with `isUniqueViolation(error, constraint?)` instead of a pre-`SELECT`.
  - Use `unaccentIlike(col, pattern)` for accent-insensitive search, never bare `ilike` (opt-in `[ESLint]` via `drizzleRules().ilike`).
- **`drizzle-kit` CJS loader:** `drizzle-kit` loads `packages/db/src/schema/*.ts` through a CJS loader. Keep schema files free of ESM-only runtime imports (shared packages imported by schemas must emit CJS or dual ESM+CJS; `@bonsai-dev/core` emits dual ESM+CJS).
- **Better Auth `drizzleAdapter`:** when Drizzle tables map `camelCase` JS property names to `snake_case` SQL columns, Better Auth's `drizzleAdapter` resolves `additionalFields` (and custom field mappings) against the Drizzle JS property names, not raw SQL column names.

## 2. Drizzle queries

Tables, operators (`eq`, `and`, `desc`…) and `sql` come from `@app/db` `[ESLint]`, the client from `ctx.db`. Write SQL-shaped queries with `db.select()`:

```ts
// ✅ select, wire-safe columns only
const [order] = await db
  .select({ publicId: tables.orders.order.publicId, totalCents: tables.orders.order.totalCents })
  .from(tables.orders.order)
  .where(and(eq(tables.orders.order.publicId, publicId), eq(tables.orders.order.userId, userId)))
  .limit(1);
```

Joins return flat rows, so watch these traps:

- **Two one-to-many children in one join multiply rows** (20 orders × 15 items = 300). Run one query per collection in a `Promise.all`; for many parents, fetch the children with `inArray` and group them in a `Map`.
- **`limit` with a join counts rows, not parents.** Page the parents first, then fetch their children.

**Exception, relational queries (`db.query.*`):** only when the result is a nested tree that the select form would turn into several queries plus manual grouping, or that needs a per-parent `limit` (the last N per parent).

Counts:

| Count | How |
| --- | --- |
| grouped | `count()` + `groupBy` |
| per row, in a subquery | `sql` from `@app/db`, outer table named in full (`${tables.orders.orderItem}.id`) |

The subquery case needs the full name because a single-table query writes the outer `id` unqualified, and the subquery's own `id` would take it.
