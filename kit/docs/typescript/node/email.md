# Transactional Email (`@bonsai-dev/email`)

Standard transactional email stack pairing provider-agnostic transport contracts (`@bonsai-dev/email`), an Amazon SES v2 transport (`@bonsai-dev/email/ses` over `aws4fetch`), and a React Email server dispatcher (`@bonsai-dev/email/react`).

---

## 1. Transport (`@bonsai-dev/email/ses`)

All transports implement `EmailTransport` from `@bonsai-dev/email` (`{ provider, isConfigured?, sendEmail }`), so swapping providers later (e.g. Amazon SES → Resend or SMTP) only changes the transport wiring.

- **Env-backed transport (`sesTransport`):** ready-to-use `EmailTransport` backed by `isSesConfigured` and `sendSesEmail`, reading `AWS_SES_REGION`, `AWS_SES_ACCESS_KEY_ID`, `AWS_SES_SECRET_ACCESS_KEY`, and `EMAIL_FROM` (plus optional `EMAIL_REPLY_TO` and `AWS_SES_CONFIGURATION_SET`). Returns `Result` errors `ses_not_configured` (missing required env vars) or `ses_send_failed` (non-2xx SES response or network/timeout error).
- **Explicit factory (preferred for tests, edge, multi-account):** `createSesClient(config)` (`SesConfig`: `region`, `accessKeyId`, `secretAccessKey`, `from`, plus optional `replyTo`, `configurationSetName`) returns an `EmailTransport` without `process.env` coupling.
- **Bounce & complaint suppression:** always attach an SES Configuration Set (`AWS_SES_CONFIGURATION_SET` / `configurationSetName`) with automatic bounce and complaint suppression enabled to protect sender reputation.

---

## 2. Server dispatcher (`src/server/email/send-email.ts`)

Use the optional `@bonsai-dev/email/react` subpath (optional peer deps: `react` and `@react-email/render`, keeping `@bonsai-dev/email` and `@bonsai-dev/email/ses` React-free) to wire a single server dispatcher:

```ts
import { createReactEmailSender } from "@bonsai-dev/email/react";
import { sesTransport } from "@bonsai-dev/email/ses";
import { logger } from "@app/api";

export const sendEmail = createReactEmailSender({
  transport: sesTransport,
  logger,
});
```

Pass an explicit `EmailTransport` (e.g. `createSesClient(config)` or a custom provider adapter) for tests, edge runtimes, or alternative providers. `createReactEmailSender` enforces these guarantees out of the box:

- **Safe dev fallback, strict in prod:** skips sending (`logger.warn("email.skipped", ...)` + `result.ok({ skipped: true, messageId: null })`) **only** when `allowDevSkip` is `true` (default), `transport.isConfigured?.()` is `false`, and `process.env.NODE_ENV !== "production"`. Never silently skips in production — missing credentials in prod return the transport's error (e.g. `ses_not_configured`).
- **Render once:** calls `await render(input.react)` once and derives plain text via `toPlainText(html)` from `@react-email/render` instead of rendering the React tree twice.
- **Result propagation & structured logging:** captures render errors via `logger.captureError(...)` and returns `result.err("email_render_failed", ...)`, captures transport failures and bubbles the failed transport `Result` as-is ([architecture.md](architecture.md)), and logs `email.sent` with `transport.provider` on success. Only throw at third-party callback boundaries (such as auth provider hooks) that require a rejected promise to signal failure.

<!-- @include ./_blocks/react-email.md when docs/typescript/react -->
