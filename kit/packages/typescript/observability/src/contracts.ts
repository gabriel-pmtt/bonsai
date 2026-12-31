// Provider-agnostic logger and observability transport contracts shared across adapters (PostHog, Sentry, etc.).
import type { LogAttributeValue, LogProps } from "./logging/scrub-log-props";

export type RequestLogOutcome = "unexpected_err" | "business_err" | "ok";

export type RequestLogMeta = {
  outcome: RequestLogOutcome;
  shouldEmit: boolean;
  durationMs: number;
  type: string;
};

/** [server] Provider-agnostic server logger contract (wide events + error capture). */
export type StructuredLogger = {
  captureError: (error: unknown, props?: LogProps) => void;
  info: (event: string, props?: LogProps) => void;
  warn: (event: string, props?: LogProps) => void;
  emitRequest: (meta: RequestLogMeta) => void;
  shutdown: () => Promise<void>;
};

/** [server] Provider-agnostic transport sink implemented by backend adapters (e.g. PostHog, Sentry, OpenTelemetry). */
export type ObservabilityTransport = {
  logger: {
    error: (body: string, attributes?: Record<string, LogAttributeValue>) => void;
    info: (body: string, attributes?: Record<string, LogAttributeValue>) => void;
    warn: (body: string, attributes?: Record<string, LogAttributeValue>) => void;
  };
  captureException: (
    error: unknown,
    options?: { properties?: Record<string, LogAttributeValue>; distinctId?: string },
  ) => void;
  shutdown: () => Promise<void>;
};

/** [client] Provider-agnostic client/mobile logger contract (identity, route context, error capture, flush). */
export type ClientLogger = {
  captureError: (error: unknown, props?: LogProps) => void;
  identifyUser: (userPublicId: string | null) => void;
  info: (event: string, props?: LogProps) => void;
  warn: (event: string, props?: LogProps) => void;
  setRoute: (route: string | null) => void;
  flush: () => Promise<void>;
};
