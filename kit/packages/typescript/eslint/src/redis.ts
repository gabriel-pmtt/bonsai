// Redis ESLint preset blocking `redis.keys()` in favor of cursor-based `redis.scan`.

/** Returns the Redis rule preset (forbids blocking `redis.keys()` calls). */
export function redisRules() {
  return {
    syntax: [
      {
        message: "Never call `redis.keys()`: iterate with `redis.scan` (`count: 200`) instead.",
        selector:
          "CallExpression:matches([callee.object.name=/redis/i], [callee.object.property.name=/redis/i])[callee.property.name='keys']",
      },
    ],
  };
}
