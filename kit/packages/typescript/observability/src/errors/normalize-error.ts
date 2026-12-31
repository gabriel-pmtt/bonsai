// [server + client] Coerces any thrown value into an `Error` instance so loggers and error trackers always receive a stack/message.

/** Coerces any thrown value into an `Error` instance so loggers always receive a stack/message. */
export function normalizeError(error: unknown) {
  if (error instanceof Error) return error;

  if (typeof error === "string") return new Error(error);

  try {
    const serialized = JSON.stringify(error);
    return new Error(serialized ?? String(error));
  } catch {
    return new Error(String(error));
  }
}
