# tRPC Transport Conventions (`packages/api`)

tRPC serves as the **entry layer** (wire contract) on top of the 3-layer backend in [architecture.md](architecture.md).

```text
apps/web & apps/mobile ─► /api/trpc ─► packages/api/src/routers/*.ts ─► use-cases/
```

## 1. Routers & procedures

- Routers live in `routers/*.ts` (`*Router`), acting as the entry layer in [architecture.md](architecture.md).
- **`src/index.ts`** exports `appRouter`, `AppRouter`, `RouterOutputs`, and `RouterData`; derive app types from it (`RouterData["orders"]["list"]`).
- Each procedure picks **public or protected**, declares its **Zod input** (`camelCase` fields; inline vs. shared `…Schema` per [typescript/conventions.md](../conventions.md)), and passes **one use-case directly** to `.query()` / `.mutation()` (no wrapper arrow function).
- Use cases accept `ProtectedArgs<TInput>` or `PublicArgs<TInput>` from `trpc.ts` (structural `{ ctx: { db, userId }, input }`, never reading extra context fields).

```ts
// ✅ routers/orders.ts
save: protectedProcedure.input(OrderSchema).mutation(saveOrder),
```

```ts
// ❌ a query in the router, and an owner id taken from the input
save: protectedProcedure
  .input(OrderSchema.extend({ userId: z.number() }))
  .mutation(async (opts) => {
    await opts.ctx.db.insert(tables.orders.order).values({ ...opts.input, userId: opts.input.userId });
  }),
```

| Procedure | When | Use-case type |
| --- | --- | --- |
| `publicProcedure` | a signed-out visitor may read it | `PublicArgs<TInput>` (`ctx.userId: number \| null`) |
| `protectedProcedure` | owner-only; throws `UNAUTHORIZED` when signed out | `ProtectedArgs<TInput>` (`ctx.userId: number`) |

## 2. Serving and calling

- **Serving:** expose all procedures through a single catch-all handler (`fetchRequestHandler` at `/api/trpc/*`) — no per-endpoint API routes.
- **Mask `INTERNAL_SERVER_ERROR` in `errorFormatter` (mandatory):** by default tRPC serializes `error.message` (which leaks raw SQL queries, bound `params`, and stack traces over HTTP). Configure `initTRPC.create({ errorFormatter })` to replace `shape.message` with a generic server error string and strip `shape.data.stack` on `INTERNAL_SERVER_ERROR`; keep full diagnostics in server logs and error tracking only.

```ts
// ✅ mask internal errors before they leave the server
errorFormatter({ error, shape }) {
  if (error.code !== "INTERNAL_SERVER_ERROR") return shape;

  const { stack: _stack, ...data } = shape.data;
  return { ...shape, data, message: "Internal server error" };
}
```

- **Calling:** clients call procedures via `useTRPC()` (`trpc.foo.queryOptions()` / `trpc.foo.mutationOptions()`); mobile sends the session cookie in the `cookie` header.
