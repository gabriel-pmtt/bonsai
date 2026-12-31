# Observability (`@bonsai-dev/observability`)

Provider-agnostic observability conventions and zero-dependency, pure-JS primitives split cleanly between **Errors** and **Logging** (no `node:*` imports — safe to import in server, web, and Expo).

## Core rules

- **Wide Events per request (server):** emit one structured request event per transport call instead of scattering ad-hoc `console.log` calls; attach `requestId`, `path`, `steps`, and `userPublicId` via a single `AsyncLocalStorage` store initialized at server startup.
- **Separate business refusals from crashes:** map `isResultErr(value)` from `@bonsai-dev/core/result` to `outcome: "business_err"` and unhandled throws to `outcome: "unexpected_err"`.
- **Never leak secrets, PII, or SQL `params`:** scrub sensitive keys before emitting logs and normalize Drizzle/Postgres errors before capturing so bound query parameters never reach external trackers.
- **No duplicate dev logs:** error capture helpers print a concise terminal block in non-production — never pair `captureError` with a duplicate `console.error`.

## Primitives (`@bonsai-dev/observability`)

| Area | Exports | Runtime |
| --- | --- | --- |
| **Errors** | `normalizeError`, `formatErrorBlock`, `logDevClientError` | **Server + Client** — coerce thrown values and format dev console/terminal error blocks (unwrapped `cause`, PG details, SQL `<= 180` chars, up to 2 project stack frames). |
| **Errors (DB capture)** | `normalizeErrorForCapture` (`PgErrorMeta`) | **Server** *(safe on client)* — turns Drizzle/Postgres errors into clean `PostgresError` / `DatabaseQueryError` instances (preserving stack frames) + `pgMeta` (`sql <= 500` chars, never bound `params` or Postgres `detail`, which embeds row values). |
| **Logging** | `scrubLogProps` (`LogProps`, `LogAttributeValue`) | **Server + Client** — PII/secret redaction + cycle/depth guards before emitting logs. |
| **Logging (request)** | `setLogContextStore`, `runWithLogContext`, `getLogContext` | **Server only** — single `AsyncLocalStorage` store source of truth injected at startup for Wide Events across adapters. |
| **Contracts** | `StructuredLogger`, `ObservabilityTransport`, `ClientLogger` | **Types only** — server (`StructuredLogger`, `ObservabilityTransport`) and client (`ClientLogger`) interfaces for adapters (PostHog, Sentry, etc.). |

<!-- @include ./_blocks/posthog-node.md when pkg:@bonsai-dev/posthog && docs/typescript/node || pkg:@bonsai-dev/posthog && !docs/typescript/expo -->

<!-- @include ./_blocks/posthog-expo.md when pkg:@bonsai-dev/posthog && docs/typescript/expo -->
