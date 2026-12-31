// Fail-open JSON-safe read-through cache helper backed by Upstash Redis and Zod validation.
import { getRedis } from "./_private/client";

export type JsonPrimitive = boolean | string | number | null;
export type JsonObject = { [key: string]: JsonValue | undefined };
export type JsonArray = JsonValue[];
export type JsonValue = JsonPrimitive | JsonObject | JsonArray;

export type RedisCacheClient = {
  set: (key: string, value: unknown, options: { ex: number }) => Promise<unknown>;
  get: (key: string) => Promise<unknown>;
};

export type ReadThroughSchema<T extends JsonValue> = {
  safeParse: (input: unknown) => { success: true; data: T } | { success: false };
};

/**
 * Fail-open DTO cache backed by Upstash Redis. Validates cached values with `schema`, skips caching `null` misses,
 * and restricts cached payloads to JSON-safe shapes at compile time.
 */
export async function readThrough<T extends JsonValue, R extends null | T = T>(args: {
  client?: RedisCacheClient | null;
  schema: ReadThroughSchema<T>;
  fn: () => Promise<R>;
  key: string;
  ttl: number;
}) {
  const redis = args.client === undefined ? getRedis() : args.client;

  if (!redis) return args.fn();

  try {
    const cached = await redis.get(args.key);

    if (cached !== null && cached !== undefined) {
      const parsed = args.schema.safeParse(cached);

      if (parsed.success) return parsed.data as R;
    }
  } catch (error) {
    console.error("[cache] read failed, falling through:", error);
  }

  const value = await args.fn();

  if (value === null || value === undefined) return value;

  try {
    await redis.set(args.key, value, { ex: args.ttl });
  } catch (error) {
    console.error("[cache] write failed:", error);
  }

  return value;
}
