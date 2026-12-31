# Packages

[← README](../README.md)

Small, independent libraries. Install only the ones you need, then sync again to get the docs that match:

```bash
pnpm add @bonsai-dev/<package>
pnpm bonsai sync
```

## Foundation

- **[`@bonsai-dev/cli`](../kit/packages/cli)**: syncs the conventions and skills. It's the only one every project needs. [Guide](usage.md)
- **[`@bonsai-dev/core`](../kit/packages/typescript/core)**: typed results, date helpers and Zod helpers. Use it to return errors as values instead of throwing them. [Guide](../kit/docs/typescript/conventions.md)
- **[`@bonsai-dev/eslint`](../kit/packages/typescript/eslint)**: the conventions as lint rules. Use it to catch broken conventions while you type. [Guide](../kit/docs/typescript/eslint/eslint.md)

## Data

- **[`@bonsai-dev/react-query`](../kit/packages/typescript/react-query)**: query and mutation hooks that understand typed results. Use it when a React or Expo app calls your API. [Guide](../kit/docs/typescript/react/conventions.md)
- **[`@bonsai-dev/drizzle`](../kit/packages/typescript/drizzle)**: Postgres helpers for Drizzle. Use it to search without worrying about accents and to detect duplicate values. [Guide](../kit/docs/typescript/drizzle/drizzle.md)
- **[`@bonsai-dev/redis`](../kit/packages/typescript/redis)**: caching and rate limiting with Upstash Redis. Use it to protect an endpoint or avoid repeating a slow query. [Guide](../kit/docs/typescript/redis/redis.md)

## Files

- **[`@bonsai-dev/files`](../kit/packages/typescript/files)**: file validation and image processing. Use it when people upload files, whatever storage you choose. [Guide](../kit/docs/typescript/node/files.md)
- **[`@bonsai-dev/r2`](../kit/packages/typescript/r2)**: storage on Cloudflare R2. Use it to upload, publish and delete stored files. [Guide](../kit/docs/typescript/node/r2.md)

## Email

- **[`@bonsai-dev/email`](../kit/packages/typescript/email)**: transactional emails with Amazon SES and React Email. Use it for messages such as confirmations and password resets. [Guide](../kit/docs/typescript/node/email.md)

## Logs and errors

- **[`@bonsai-dev/observability`](../kit/packages/typescript/observability)**: structured logs and clean errors, with any logging provider. [Guide](../kit/docs/typescript/observability/observability.md)
- **[`@bonsai-dev/posthog`](../kit/packages/typescript/posthog)**: sends those logs and errors to PostHog, from Node and Expo. [Guide](../kit/docs/typescript/observability/observability.md)
