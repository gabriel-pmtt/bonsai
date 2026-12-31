// Internal lazily-cached Upstash Redis REST client resolved from `UPSTASH_REDIS_REST_*` env vars.
import { Redis } from "@upstash/redis";

let cachedRedis: { client: Redis; key: string } | null = null;

// Upstash Redis is REST/HTTP-based, so one shared client is reused across requests with no connection pool.
export function getRedis() {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (!url || !token) return null;

  const key = `${url}:${token}`;

  if (cachedRedis && cachedRedis.key === key) return cachedRedis.client;

  const client = new Redis({ url, token });
  cachedRedis = { key, client };

  return client;
}
