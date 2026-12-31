# Redis (`@bonsai-dev/redis`)

TypeScript / Upstash Redis conventions on top of [database/redis/redis.md](../../database/redis/redis.md) (REST/HTTP — one lazily-created shared client, no connection pool).

## Kit helpers (`@bonsai-dev/redis`)

- **Explicit client factory (preferred):** create a client with `createRedisClient({ url, token })` and pass it into `createRateLimiter({ redis, ... })` or `readThrough({ client, ... })` (omitting `redis` falls back to `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`).
- **Rate limiting:** sliding-window helper lives in `@bonsai-dev/redis` (`createRateLimiter` + fail-open `checkRateLimit` using `@upstash/ratelimit`). Return HTTP `429` with `Retry-After` when `overLimit` is true.
- **DTO read-through cache:** when caching a composed result from multiple queries (instead of one SQL query), use `readThrough({ key, ttl, schema, fn })` from `@bonsai-dev/redis` (fails open on Redis errors, validates reads with Zod, skips caching `null` misses, and enforces JSON-safe DTOs via `JsonValue` at compile time — never cache raw DB rows with `Date` or `BigInt`).
- **Pattern deletion `[ESLint]`:** iterate with `redis.scan` (`count: 200`), never `redis.keys`.

<!-- @include ./_blocks/drizzle.md when docs/typescript/drizzle -->
