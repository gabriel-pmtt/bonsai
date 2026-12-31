## Talking to the API (`@bonsai-dev/react-query`)

For API calls returning `Result` (`{ ok: true, data } | { ok: false, error }`), use `useApiQuery` / `prefetchApiQuery` and the app's `useApiMutation` built via `createApiMutation`. For non-API async state or third-party fetches, use `useQuery` / `useMutation` from `@tanstack/react-query` directly:

- **`useApiQuery`:** unwraps `Result` so `data` is the success payload (supporting TanStack Query's `select`), lands refusals in `error` / `isError` as a `ResultError`, and skips automatic retries on `ResultError` and HTTP/tRPC 4xx-5xx errors (retrying only network/transient failures).
- **`useApiMutation`:** unwraps `Result`, maps server `fields` errors onto `react-hook-form` (`setError` / `setFocus`), handles optimistic updates + rollback via `applyOptimistic`, and drives client-controlled toast feedback from `message` / `description` via a single `toast` option (`true` by default, `"error-only"` to silence success toasts, `false` to handle feedback inline; offline/server error copy is customizable via `messages` for i18n).
