## `redisRules()` — Upstash Redis

**Scope:** Server / API packages using Redis · **Docs:** [typescript/redis/redis.md](../redis/redis.md)

| Kind | Rule |
| --- | --- |
| Syntax | Never call `redis.keys()`: iterate with `redis.scan` (`count: 200`) instead. |
