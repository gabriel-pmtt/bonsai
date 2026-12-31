import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { type RedisCacheClient, readThrough } from "./index";

const SummarySchema = z.object({
  id: z.string(),
  count: z.number(),
  note: z.string().optional(),
});

function createMemoryRedis() {
  const store = new Map<string, { value: unknown; ex: number }>();

  const client: RedisCacheClient = {
    async get(key) {
      return store.get(key)?.value ?? null;
    },
    async set(key, value, options) {
      store.set(key, { value, ex: options.ex });
    },
  };

  return { store, client };
}

describe("readThrough", () => {
  it("caches a valid JSON DTO on miss and returns it on hit", async () => {
    const { store, client } = createMemoryRedis();
    const fn = vi.fn(async () => ({ count: 3, id: "ord_1" }));

    const first = await readThrough({ fn, client, ttl: 60, key: "k:1", schema: SummarySchema });
    const second = await readThrough({ fn, client, ttl: 60, key: "k:1", schema: SummarySchema });

    expect(first).toEqual({ count: 3, id: "ord_1" });
    expect(second).toEqual({ count: 3, id: "ord_1" });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(store.get("k:1")).toEqual({ ex: 60, value: { count: 3, id: "ord_1" } });
  });

  it("treats a schema mismatch as a cache miss and refreshes the entry", async () => {
    const { store, client } = createMemoryRedis();
    store.set("k:stale", { ex: 60, value: { id: "ord_1", count: "wrong-type" } });

    const fn = vi.fn(async () => ({ count: 5, id: "ord_1" }));
    const res = await readThrough({ fn, client, ttl: 120, key: "k:stale", schema: SummarySchema });

    expect(res).toEqual({ count: 5, id: "ord_1" });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(store.get("k:stale")).toEqual({ ex: 120, value: { count: 5, id: "ord_1" } });
  });

  it("never caches null misses", async () => {
    const { store, client } = createMemoryRedis();
    const fn = vi.fn(async () => null);

    const res = await readThrough({ fn, client, ttl: 60, key: "k:missing", schema: SummarySchema });

    expect(res).toBeNull();
    expect(store.has("k:missing")).toBe(false);
  });

  it("fails open when Redis is absent or throws on get/set", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const brokenClient: RedisCacheClient = {
      async get() {
        throw new Error("redis down");
      },
      async set() {
        throw new Error("redis down");
      },
    };

    const withoutRedis = await readThrough({
      ttl: 60,
      client: null,
      key: "k:none",
      schema: SummarySchema,
      fn: async () => ({ count: 1, id: "ord_2" }),
    });
    const withBroken = await readThrough({
      ttl: 60,
      key: "k:err",
      client: brokenClient,
      schema: SummarySchema,
      fn: async () => ({ count: 2, id: "ord_3" }),
    });

    expect(withoutRedis).toEqual({ count: 1, id: "ord_2" });
    expect(withBroken).toEqual({ count: 2, id: "ord_3" });
    expect(errorSpy).toHaveBeenCalledTimes(2);
    errorSpy.mockRestore();
  });

  it("rejects non-JSON schemas (Date, BigInt) at compile time", () => {
    const DateSchema = z.object({ createdAt: z.date() });
    const BigIntSchema = z.object({ total: z.bigint() });

    const checkTypes = async () => {
      // @ts-expect-error Date is not JSON-safe
      await readThrough({ ttl: 60, client: null, key: "k:date", schema: DateSchema, fn: async () => ({ createdAt: new Date() }) });
      // @ts-expect-error BigInt is not JSON-safe
      await readThrough({ ttl: 60, client: null, key: "k:big", schema: BigIntSchema, fn: async () => ({ total: 1n }) });
    };

    expect(typeof checkTypes).toBe("function");
  });
});
