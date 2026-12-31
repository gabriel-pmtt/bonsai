## Drizzle query cache (`upstashCache`)

Wire `upstashCache` into the server-only DB client (`packages/db/src/client.ts`) — return `undefined` when `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` are unset so Drizzle falls back to its no-op cache (`drizzle(pool, { schema, cache: createQueryCache() })`).

Opt in only on read-heavy queries with `.$withCache(...)`:

```ts
const items = await db
  .select({ ... })
  .from(tables.orders.orderItem)
  .where(...)
  .$withCache({
    autoInvalidate: false,
    tag: versioned(["uploads", "list", filterHash]),
    config: { ex: 60 * 15 },
  });
```

| `autoInvalidate` | When |
| --- | --- |
| `true` (default) | Rarely-written reference tables (`catalog.category`, `catalog.item`) — Drizzle busts entries on any write to touched tables. |
| `false` | Higher-write or joined tables — pair with explicit, surgical invalidation on mutations that actually change that slice. |

### Pattern-based tag invalidation

Drizzle stores `.$withCache` tags in the Redis hash `__tagsMap__`, and `db.$cache.invalidate({ tags })` only accepts exact names. To bust a family of parameterized queries (e.g. all filtered pages), iterate `__tagsMap__` with cursor-based `redis.hscan` (avoiding `O(N)` blocking `hkeys`) and catch errors so a failed bust never breaks a mutation:

```ts
export async function invalidateByPrefix(substring: string) {
  if (!redis) return;
  try {
    const tags: string[] = [];
    let cursor = "0";
    do {
      const [nextCursor, entries] = await redis.hscan("__tagsMap__", cursor, { count: 200 });
      for (let i = 0; i < entries.length; i += 2) {
        const field = String(entries[i]);
        if (field.includes(substring)) tags.push(field);
      }
      cursor = String(nextCursor);
    } while (cursor !== "0");
    if (tags.length > 0) await db.$cache?.invalidate({ tags });
  } catch (error) {
    console.error("[cache] invalidation failed:", error);
  }
}
```
