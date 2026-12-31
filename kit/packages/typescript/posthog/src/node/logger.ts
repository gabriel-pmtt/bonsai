// PostHog logger factory (`createPostHogLogger`) and env-backed default singleton (`logger`).
import type { StructuredLogger, RequestLogMeta, LogProps } from "@bonsai-dev/observability";

import { PostHog } from "posthog-node";

import { createApiLogger } from "./create-api-logger";

export type PostHogLoggerConfig = {
  apiKey?: string | null;
  prettyPrint?: boolean;
  environment?: string;
  serviceName?: string;
  host?: string;
};

const DEFAULT_POSTHOG_HOST = "https://us.i.posthog.com";

let configuredServiceName: undefined | string;
let cachedLogger: ReturnType<typeof createApiLogger> | undefined;

/** Creates a structured PostHog logger bound to explicit configuration (no `process.env` coupling). */
export function createPostHogLogger(config: PostHogLoggerConfig) {
  const service = config.serviceName?.trim() || "app-api";
  const apiKey = config.apiKey?.trim();
  const client = apiKey
    ? new PostHog(apiKey, {
        logs: { serviceName: service },
        host: config.host?.trim() || DEFAULT_POSTHOG_HOST,
      })
    : null;

  return createApiLogger({
    client,
    service,
    prettyPrint: config.prettyPrint,
    environment: config.environment?.trim() || "development",
  });
}

/** Overrides the default `serviceName` tag and resets the cached env-backed PostHog logger. */
export function configureLogger(options: { serviceName?: string }) {
  configuredServiceName = options.serviceName;
  cachedLogger = undefined;
}

/** Lazily initialized PostHog logger singleton (`info`, `warn`, `captureError`, `emitRequest`, `shutdown`). */
export const logger: StructuredLogger = {
  async shutdown() {
    await getDefaultLogger().shutdown();
  },

  emitRequest(meta: RequestLogMeta) {
    getDefaultLogger().emitRequest(meta);
  },

  info(event: string, props?: LogProps) {
    getDefaultLogger().info(event, props);
  },

  warn(event: string, props?: LogProps) {
    getDefaultLogger().warn(event, props);
  },

  captureError(error: unknown, props?: LogProps) {
    getDefaultLogger().captureError(error, props);
  },
};

function getDefaultLogger() {
  if (cachedLogger) return cachedLogger;

  cachedLogger = createPostHogLogger({
    host: process.env.POSTHOG_HOST,
    apiKey: process.env.POSTHOG_API_KEY,
    environment: process.env.POSTHOG_ENV?.trim() || process.env.NODE_ENV || "development",
    serviceName: configuredServiceName ?? (process.env.POSTHOG_SERVICE_NAME?.trim() || undefined),
  });

  return cachedLogger;
}
