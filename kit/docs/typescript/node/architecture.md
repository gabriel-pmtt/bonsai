# Server Architecture (3-Layer Modular Monolith)

Transport-agnostic **3-Layer Modular Monolith** architecture for Node/TypeScript backends (`use-cases/` and `domains/`) in full-stack frameworks (TanStack Start, Next.js) or dedicated API servers. Pair with your transport doc (e.g. tRPC or TanStack Start), ORM doc (e.g. Drizzle), and cache/rate-limiting doc (e.g. Redis).

> Actions doing 3+ distinct jobs → thin orchestrator + named steps in the same file ([core/conventions.md](../../core/conventions.md) → "Top-Down Orchestration").

**At a glance**

```text
Entry layer (routers / createServerFn / HTTP routes)   wire contract: auth + Zod + calls 1 use-case
  └─► use-cases/<area>/                                orchestrates 1+ domains & transactions (zero SQL)
        ├─► domains/<domain>/                          isolated domain: owns its Postgres schema + pure rules
        └─► cross-reads/<area>/                        read-only escape hatch for cross-schema SQL reads
```

---

## 1. Folder shape & 3-layer boundaries

```text
src/
├── <entry-layer>/                            ← thin wire contract (tRPC routers, createServerFn, or HTTP routes)
├── use-cases/
│   └── orders/
│       ├── index.ts                          ← exports all use-cases for this area
│       └── create-order.ts                   ← orchestrates 1+ domains (zero SQL; may open `db.transaction`)
├── domains/
│   └── orders/
│       ├── index.ts                          ← domain front door (only file `use-cases/` may import)
│       ├── create-order.ts                   ← domain operation + its private steps below it
│       ├── refunds/                          ← subfolder when an operation grows complex (recurses freely)
│       │   ├── index.ts                      ← front door for this operation subfolder
│       │   ├── issue-refund.ts
│       │   └── chargeback/
│       │       ├── index.ts
│       │       ├── handle-chargeback.ts
│       │       └── parse-dispute.ts
│       └── _private/                         ← helpers shared across operations in this domain (domain root only)
└── cross-reads/
    └── orders/
        └── search-orders.ts                  ← read-only cross-schema SQL (`JOIN`, `GROUP BY`, `ORDER BY`, pagination)
```

- **Natural naming (no redundant suffixes):** the folder already identifies the layer (`use-cases/orders/create-order.ts` exports `createOrder`; `domains/orders/find-order.ts` exports `findOrder`).
- **1 operation per file `[ESLint]`:**
  - `use-cases/`: strictly **1 exported use-case function** per file.
  - `domains/` & `cross-reads/`: **1 operation per file** — never bundle unrelated operations in the same file, even on the same entity (e.g. `createItem` + `listItems` in one file is wrong), and never bundle operations just to stay under the directory file-count cap; create a `kebab-case/` subfolder instead. Up to **2 exported functions** in a single file are allowed **only** when they are sequential phases of the exact same operation (e.g. `findOrderDetail` + `formatOrderDetail`, or `prepareCreateOrder` + `insertOrder` when a use-case bridges another domain between them).
- **Subfolders & `_private/` (`[ESLint]`):** file/function size and directory file-count limits live in `@bonsai-dev/eslint`. Keep simple operations flat with private steps below the export; promote a complex operation with exclusive sub-flows into `<operation>/` with an `index.ts` front door (recurses freely), and group repeated sibling operations into barrel-free `kebab-case/` subfolders (`refunds/`, `stripe/`). Keep `_private/` at the domain root only (never nested inside an operation subfolder, and never exported by `index.ts` `[ESLint]`).
- **Rigid 3-layer boundaries `[ESLint]`** *(enforced uniformly—even for simple reads—so neither humans nor AI agents skip the orchestration layer)*:
  1. **Entry → `use-cases/` only:** auth + Zod + 1 use-case (never `domains/`, `cross-reads/`, or runtime `@app/db`). Always scope personal data by authenticated `ctx.userId`, never an input user id.
  2. **`use-cases/` → `domains/<name>` & `cross-reads/<area>` only (zero SQL):** import domains only through their `index.ts` front door, `cross-reads/` when cross-schema SQL is required, and `import type` from `@app/db`. Open `db.transaction(tx => …)` here when writes span multiple domains and pass `tx` down.
  3. **`domains/` are isolated:** never import another domain, `cross-reads/`, `use-cases/`, or the entry layer. Each domain reads and writes only its own schema's tables (`tables.<domain>.*`); cross-domain composition happens in `use-cases/` via batch lookups.
  4. **`cross-reads/` escape hatch `[ESLint]`:** strictly for read-only queries that genuinely require cross-domain SQL (`JOIN`, `GROUP BY`, `ORDER BY`, or paginated search across schemas). May read any `tables.*` schema, must never mutate (no `.insert()`, `.update()`, `.delete()`), and must never import `domains/`, `use-cases/`, or the entry layer. Never use `cross-reads/` for simple single-record lookups or list enrichment that batch lookups handle cleanly.
- **Domain args:** accept `{ ctx, input }` directly when the shape matches the use-case; unpack into flat domain args (`db`/`tx`, ids, values) only when a domain operation needs a subset, `tx`, or a different shape.

## 2. Domain lookups

- **Match lookup cardinality (`find<Entity>` vs `find<Entities>`):**
  - **Singular (`findUser`, `findOrder`):** fetch one record (`eq` + `.limit(1)`) and return `Promise<Entity | null>`. Never wrap a single ID in a 1-element array (`findUsers({ db, ids: [id] })` + `.get(id)`) just to reuse a batch helper, and avoid overloaded single/batch functions.
  - **Plural batch (`findUsers`, `findOrders`):** accept `{ db, ids: number[] }` and return `Promise<Map<number, Entity>>` for enriching lists in `use-cases/` without N+1 queries.
- **Unify unique-key single lookups in one function:** expose one singular `find<Entity>` file accepting a discriminated union of unique keys instead of multiplying `find-user-by-id.ts`, `find-user-by-public-id.ts`, and `find-user-by-slug.ts` — same `Entity | null` return type, zero casts, zero overloads, and zero duplicate column selects:

```ts
// ✅ one singular lookup for all unique keys + separate plural batch lookup
export async function findUser(
  args: { db: Db } & ({ id: number } | { publicId: string } | { username: string }),
): Promise<User | null> { … }

export async function findUsers(args: { db: Db; ids: number[] }): Promise<Map<number, User>> { … }

// ❌ wrapping a single ID in a batch lookup, or duplicating findUserById / findUserByPublicId / findUserBySlug
const user = (await findUsers({ db, ids: [userId] })).get(userId) ?? null;
```

## 3. Results

Every action returns a `Result` discriminated union from `@bonsai-dev/core/result` (`{ ok: true, data, message?, description? } | { ok: false, error, message?, description?, fields? }`). Check `if (!res.ok)` first to narrow `res.data`, and bubble failed results directly without re-wrapping:

```ts
// ✅ bubble the failed result as-is (preserves error, message, description, fields)
const res = await listItems({ where });
if (!res.ok) return res;
return result.ok({ rows: res.data, totalCount });

// ❌ drops the original error code, message, and field errors
if (!res.ok) return result.err("failed");
```

- **Messages & field errors:** the server returns semantic error codes plus optional `message` / `description` and `fields` — `result.ok(data, { message: "…" })` or `result.err("slug", { message: "…", fields: { … } satisfies ResultFields<typeof args.input> })`. The server never returns UI commands (toasts, redirects, URL params); the client decides how to present `message` / `description`.
- **Observability middleware:** use `isResultErr(value)` from `@bonsai-dev/core/result` in transport middleware to distinguish expected business refusals from unexpected throws.
- **`try / catch`:** only add `try / catch` to translate an expected error (e.g. a database unique-violation helper or an external fetch); never swallow unexpected throws — either let them bubble as HTTP 500 or capture them in your error tracker before returning `result.err("slug", { message: "…" })`.

**Not found vs nothing** (the client doesn't retry an `err`):

| The read… | Return | The screen reads |
| --- | --- | --- |
| can't find what was asked for (user, order, item) | `result.err("order_not_found")` | `error.reason` |
| has nothing, and that's a normal answer | `result.ok(null)` | `data === null` |

## 4. Server vs client responsibilities (BFF boundary)

Keep business rules and derived state on the server so web and mobile never duplicate domain branching, while keeping locale/timezone formatting and UI presentation on the client:

| Server sends | Client owns |
| --- | --- |
| Business rules, derived state, permissions (`status`, `canCancel`, `daysDelta`) | Icons, visual tones, layout, and static UI copy |
| Raw `ISO-8601` timestamps and integer `cents` | `Intl` date/time/currency formatting in the user's locale & timezone |
| Closed enums **as codes** (`kind: "express"`) | Typed label/icon lookup (`as const satisfies Record<Enum, …>`) |
| Optional `Result` `message` / `description` (and BFF summary copy in single-locale apps) | Deciding how to display feedback (toast, inline banner, or i18n override by error code) |

## 5. One query per thing

- **Bundle what loads and changes together:** a screen's initial query carries what it shows on open (one query per thing, not per component).
- **Split independent or on-demand data:** data that changes for a different reason or only appears in a sheet/step/tap gets its own query, owned by the component that shows it.

## 6. Naming & wire safety

- **TypeScript / API uses `camelCase`** (`publicId`, `totalCents`, `createdAt`); keep `snake_case` strictly in Postgres column/table names (mapped in the ORM/DB schema).
- **Name fields for what they mean**, not where they sit on screen (`status`, `detail`, `summary` — not `badge`, `header`, `footer`).
- **Never expose internal serial IDs or foreign keys on the wire:**

```ts
// ✅ publicId / slug on the wire
return result.ok({ publicId: order.publicId, status: order.status });

// ❌ serial id and foreign keys on the wire
return result.ok(order); // { id: 42, userId: 7, itemId: 13, … }
```

A delete returns `null`, or `{ publicId }` only when the client needs to confirm which one.
