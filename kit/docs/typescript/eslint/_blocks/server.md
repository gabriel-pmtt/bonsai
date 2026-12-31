## `serverRules()` — 3-layer Modular Monolith boundaries

**Scope:** `src/routers/**`, `src/use-cases/**`, `src/domains/**`, `src/cross-reads/**` · **Docs:** [typescript/node/architecture.md](../node/architecture.md)

| Kind | Rule |
| --- | --- |
| Rule (`use-cases/`) | `bonsai/max-exported-functions`: `["error",{"max":1}]` — strictly 1 exported use-case function per file (excluding `index.ts`, `_private/**`, `*.test.ts`). |
| Rule (`domains/`, `cross-reads/`) | `bonsai/max-exported-functions`: `["error",{"max":2}]` — max 2 exported functions per file (allows sequential phases of 1 operation; blocks bundling multiple operations; excluding `index.ts`, `_private/**`, `*.test.ts`). |
| Syntax | Keep `_private/` only at the domain root (`domains/<domain>/_private/`). Place an operation's exclusive helpers directly inside its subfolder next to its `index.ts`. |
| Syntax | `cross-reads/` is strictly read-only — never call `.insert()`, `.update()`, or `.delete()`. |
| Import | No `@app/db` *(type imports allowed)* — Entry layer must not import runtime values from `@app/db`: move DB access into a domain. |
| Import | No `@app/db/client` — Entry layer must not import `@app/db/client`: use `ctx.db` through a use-case. |
| Import | No `@app/db` *(type imports allowed)* — Use cases orchestrate domains with zero SQL — only `import type` from `@app/db`. |
| Import | No `@app/db/client` — Use cases must not import `@app/db/client`: receive `db` / `tx` from the entry layer. |
| Import | No `@/domains`, `@/domains/**`, `**/domains`, `**/domains/**` — Entry layer calls `use-cases/` only — never import `domains/` directly. |
| Import | No `@/cross-reads`, `@/cross-reads/**`, `**/cross-reads`, `**/cross-reads/**` — Entry layer calls `use-cases/` only — never import `cross-reads/` directly. |
| Import | No `@/domains/*/*`, `**/domains/*/*` — Import domains only through their `index.ts` front door (e.g. `../domains/orders`), never domain internals. |
| Import | No `@/routers`, `@/routers/**`, `**/routers`, `**/routers/**` — Use cases must not import the entry layer (`routers/`). |
| Import | No `@/domains`, `@/domains/**`, `**/domains`, `**/domains/**` — Domains are 100% isolated — never import another domain. Compose multiple domains in a use-case. |
| Import | No `@/cross-reads`, `@/cross-reads/**`, `**/cross-reads`, `**/cross-reads/**` — Domains are isolated and must never import `cross-reads/`. Compose cross-domain reads in `use-cases/`. |
| Import | No `@/use-cases`, `@/use-cases/**`, `**/use-cases`, `**/use-cases/**` — Domains are isolated and must never import `use-cases/`. |
| Import | No `@/routers`, `@/routers/**`, `**/routers`, `**/routers/**` — Domains are isolated and must never import the entry layer (`routers/`). |
| Import | No `./_private`, `./_private/**` — A domain's `index.ts` is its public front door — never re-export from `./_private/**`. |
| Import | No `@/domains`, `@/domains/**`, `**/domains`, `**/domains/**` — `cross-reads/` must not import `domains/` — compose domains and cross-reads in `use-cases/`. |
| Import | No `@/use-cases`, `@/use-cases/**`, `**/use-cases`, `**/use-cases/**` — `cross-reads/` must never import `use-cases/`. |
| Import | No `@/routers`, `@/routers/**`, `**/routers`, `**/routers/**` — `cross-reads/` must never import the entry layer (`routers/`). |
