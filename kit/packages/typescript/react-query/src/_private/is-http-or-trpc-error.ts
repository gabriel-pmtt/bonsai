// Structural check distinguishing server HTTP/tRPC 4xx-5xx error responses from offline/network failures without requiring `@trpc/client` at runtime.

/** Returns `true` when `error` represents an HTTP 4xx/5xx or tRPC server error response rather than a network/offline failure. */
export function isHttpOrTrpcError(error: unknown) {
  if (!isRecord(error)) return false;

  if (hasErrorStatus(error.status) || hasErrorStatus(error.statusCode)) return true;

  if (isRecord(error.response) && hasErrorStatus(error.response.status)) return true;

  if (isRecord(error.meta) && isRecord(error.meta.response) && hasErrorStatus(error.meta.response.status)) return true;

  if (isTrpcErrorData(error.data)) return true;

  if (isRecord(error.shape) && isTrpcErrorData(error.shape.data)) return true;

  return false;
}

function isTrpcErrorData(data: unknown) {
  if (!isRecord(data)) return false;

  if (typeof data.code === "string" && data.code.length > 0) return true;

  return hasErrorStatus(data.httpStatus);
}

function hasErrorStatus(status: unknown) {
  return typeof status === "number" && status >= 400;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
