// Explicit-config Upstash Redis client factory (no `process.env` coupling).
import { Redis } from "@upstash/redis";

export type RedisClientConfig = {
  token: string;
  url: string;
};

/** Creates an Upstash Redis REST client bound to explicit credentials. */
export function createRedisClient(config: RedisClientConfig) {
  return new Redis({ url: config.url, token: config.token });
}
