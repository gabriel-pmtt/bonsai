// Errors: coercion [server + client], Postgres/Drizzle normalization [server], dev pretty-printing [server + client].
export {
  type NormalizedCaptureError,
  type DevClientErrorContext,
  normalizeErrorForCapture,
  type ErrorBlockContext,
  logDevClientError,
  formatErrorBlock,
  type PgErrorMeta,
  normalizeError,
} from "./errors";

// Logging: PII/secret scrubbing [server + client] and per-request AsyncLocalStorage context [server only].
export {
  type LogAttributeValue,
  type LogContextStore,
  setLogContextStore,
  runWithLogContext,
  type LogContext,
  getLogContext,
  type LogLevel,
  type LogProps,
  scrubLogProps,
} from "./logging";

// Provider-agnostic adapter contracts: StructuredLogger & ObservabilityTransport [server], ClientLogger [client].
export {
  type ObservabilityTransport,
  type RequestLogOutcome,
  type StructuredLogger,
  type RequestLogMeta,
  type ClientLogger,
} from "./contracts";
