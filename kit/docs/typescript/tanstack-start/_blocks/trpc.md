## 5. tRPC Integration

- **tRPC vs `createServerFn`:** endpoints shared across clients (e.g. web + mobile) live in tRPC ([node/trpc.md](../node/trpc.md)); `createServerFn` stays for web-only server work (SSR loaders, admin actions) calling the same `use-cases/`.
- **HTTP mount:** expose `/api/trpc/*` at `src/app/api/trpc/$.ts`, forwarding requests to the tRPC handler and building request context.
