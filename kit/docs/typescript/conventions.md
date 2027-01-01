# TypeScript Conventions

TypeScript-specific rules on top of [core/conventions.md](../core/conventions.md). Mechanical rules (restricted imports, Zod schema naming, top-down export ordering, sorting, complexity/size limits) live in `@bonsai-dev/eslint` and run via `pnpm lint` / `eslint --fix`.

## Types & Schemas

- **Inferred return types by default:** let TypeScript infer return types on app code, React components, and internal monorepo workspace packages (e.g. `packages/shared`) so signatures stay concise. Annotate explicit return types only on externally published packages (e.g. npm libraries with external consumers), recursive functions, or when narrowing a union.
- **Zod schemas:** inline small input schemas used by 1 caller; extract `…Schema` into `packages/shared` once a form or second caller shares it (or when large). Derive types with `z.output<typeof MySchema>` / `z.input<typeof MySchema>`.
- **Shared package layout (`packages/shared/src/`):** cross-cutting plumbing (`uploads/`, `types/`, `utils/`) stays at the top level; business domains live under `domains/<domain>/` with domain-prefixed files: `<domain>-constants.ts` (any enum, UI label, business limit, or share path shared across API, mobile, or web — skip if empty), `<domain>-schema.ts` (or `<entity>-schema.ts` for multiple large forms), and optional pure helpers `<domain>-<topic>.ts`. Re-export everything from `packages/shared/src/index.ts` so callers always import from `@app/shared`.
- **Inline single-use types:** declare a type inline at its single use site (`function MemberRow(props: { name: string; role: Role })`) instead of lifting a one-use alias — unless it's shared, exported, or large/nested.
- **Derive from the source:** derive from Zod schemas, `ReturnType<typeof fn>`, `SuccessOf<…>`, or inferred router/ORM row types (`Pick`/`Omit`) instead of hand-typing parallel copies. Hand-type only at system boundaries or to break circular types:

```ts
// ✅ stays in sync when the schema changes
type CreateOrderInput = z.output<typeof CreateOrderSchema>;

// ❌ drifts silently when CreateOrderSchema changes
type CreateOrderInput = { itemId: string; quantity: number };
```

## TypeScript 7 alongside 6

`typescript-eslint` needs TypeScript 6 or older installed as `typescript`. To type-check with TypeScript 7, install it side by side under an alias, in every package that runs `tsc`:

```json
"typescript": "^6.0.3",
"@typescript/native": "npm:typescript@^7.1.2"
```

Both packages ship a `tsc` binary, so confirm with `pnpm exec tsc --version` that 7 is the one that runs. Projects without `typescript-eslint` can install 7 directly as `typescript`, once their other tools accept it.

<!-- @include ./_blocks/bonsai-core.md when pkg:@bonsai-dev/core -->
