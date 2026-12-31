// Fail-open rate-limit check helper for limiters created via `createRateLimiter()`.
import type { createRateLimiter } from "./create-rate-limiter";

/** Checks whether `identifier` exceeded `limiter`; fails open on Redis errors or missing config. */
export async function checkRateLimit(limiter: ReturnType<typeof createRateLimiter>, identifier: string) {
  const instance = limiter.getInstance();

  if (!instance) return { overLimit: false, retryInSeconds: 0 };

  try {
    const verdict = await instance.limit(identifier);

    return {
      overLimit: !verdict.success,
      retryInSeconds: verdict.success ? 0 : Math.max(1, Math.ceil((verdict.reset - Date.now()) / 1000)),
    };
  } catch (error) {
    console.error("[rate-limit] check failed, allowing request:", error);

    return { overLimit: false, retryInSeconds: 0 };
  }
}
