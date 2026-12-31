// [server only — backed by Node AsyncLocalStorage via `setLogContextStore`] Per-request structured log context store.
import type { LogAttributeValue } from "./scrub-log-props";

export type LogLevel = "error" | "info" | "warn";

export type LogContext = {
  fields: Record<string, LogAttributeValue>;
  userPublicId: string | null;
  hasCapturedError: boolean;
  requestId: string;
  level: LogLevel;
  steps: string[];
  path: string;
};

export type LogContextStore = {
  run: <T>(context: LogContext, fn: () => T) => T;
  getStore: () => LogContext | undefined;
};

// Single source of truth injected with Node's AsyncLocalStorage at server startup so this package stays free of `node:*` imports.
let logContextStore: LogContextStore = {
  getStore: () => undefined,
  run: (_context, fn) => fn(),
};

/** Injects the runtime context store (typically Node's `AsyncLocalStorage`) at server startup. */
export function setLogContextStore(store: LogContextStore) {
  logContextStore = store;
}

/** Returns the active request's log context, or `undefined` outside a tracked request. */
export function getLogContext() {
  return logContextStore.getStore();
}

export function runWithLogContext<T>(
  context: { userPublicId: string | null; requestId: string; path: string },
  fn: () => T,
) {
  return logContextStore.run({ ...context, steps: [], fields: {}, level: "info", hasCapturedError: false }, fn);
}
