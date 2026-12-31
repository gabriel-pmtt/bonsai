// Sliding-window rate limiter factory backed by Upstash Redis.
import type { Redis } from "@upstash/redis";

import { type Duration, Ratelimit } from "@upstash/ratelimit";

import { getRedis } from "./_private/client";

/** Creates a lazy Upstash sliding-window rate limiter (uses explicit `redis` client if passed, or falls back to env vars). */
export function createRateLimiter(config: {
  redis?: Redis | null;
  requests: number;
  window: Duration;
  name: string;
}) {
  let cached: { instance: Ratelimit; client: Redis } | null = null;

  return {
    getInstance() {
      const client = config.redis !== undefined ? config.redis : getRedis();

      if (!client) return null;

      if (cached && cached.client === client) return cached.instance;

      const instance = new Ratelimit({
        redis: client,
        analytics: false,
        prefix: `ratelimit:${config.name}`,
        limiter: Ratelimit.slidingWindow(config.requests, config.window),
      });

      cached = { client, instance };

      return instance;
    },
  };
}
