## PostHog — Node (`@bonsai-dev/posthog`)

- **Prefer explicit config:** instantiate a server logger via `createPostHogLogger({ apiKey, host?, environment?, serviceName?, prettyPrint? })` from `@bonsai-dev/posthog` (or `@bonsai-dev/posthog/node`), or `createApiLogger` with a custom/test `PostHogApiClient`; the default `logger` singleton falls back to `POSTHOG_API_KEY`, `POSTHOG_HOST`, `POSTHOG_ENV`, and `POSTHOG_SERVICE_NAME`.
- **Startup wiring (mandatory for wide events):** call `setLogContextStore(new AsyncLocalStorage())` once at server startup so `runWithLogContext` and `logger.emitRequest` attach per-request wide-event context (without it, `emitRequest` is a no-op).
- **Error capture & shutdown:** call `logger.captureError(error, { reason: "slug" })` before returning a translated `result.err`, and `await logger.shutdown()` on graceful exit; built on `@bonsai-dev/observability` (re-exporting `setLogContextStore`, `runWithLogContext`, and `logDevClientError`).
