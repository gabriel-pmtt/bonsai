// Structured API logger factory backed by PostHog, automatically enriching logs with request context and scrubbing secrets.
import {
  type ObservabilityTransport,
  normalizeErrorForCapture,
  type StructuredLogger,
  type RequestLogMeta,
  formatErrorBlock,
  getLogContext,
  type LogLevel,
  type LogProps,
  scrubLogProps,
} from "@bonsai-dev/observability";

export type PostHogApiClient = ObservabilityTransport;

export type CreateApiLoggerArgs = {
  client: PostHogApiClient | null;
  prettyPrint?: boolean;
  environment: string;
  service?: string;
};

/** Creates a structured logger (`info`, `warn`, `captureError`, `emitRequest`, `shutdown`) bound to a PostHog API client. */
export function createApiLogger(args: CreateApiLoggerArgs): StructuredLogger {
  const service = args.service ?? "api";
  const shouldPrettyPrint = args.prettyPrint ?? process.env.NODE_ENV !== "production";

  return {
    async shutdown() {
      if (!args.client) return;

      await args.client.shutdown();
    },

    info(event: string, props?: LogProps) {
      const context = getLogContext();

      if (context) {
        context.steps.push(event);
        Object.assign(context.fields, scrubLogProps(props));

        return;
      }

      if (!args.client) return;

      args.client.logger.info(event, { ...scrubLogProps(props), service, environment: args.environment });
    },

    warn(event: string, props?: LogProps) {
      const context = getLogContext();

      if (context) {
        context.steps.push(event);
        Object.assign(context.fields, scrubLogProps(props));

        if (context.level === "info") context.level = "warn";

        return;
      }

      if (!args.client) return;

      args.client.logger.warn(event, { ...scrubLogProps(props), service, environment: args.environment });
    },

    emitRequest(meta: RequestLogMeta) {
      if (!args.client) return;

      const context = getLogContext();

      if (!context) return;

      if (!meta.shouldEmit && context.steps.length === 0 && !context.hasCapturedError) return;

      const outcome = context.hasCapturedError ? "unexpected_err" : meta.outcome;
      const level: LogLevel = outcome === "unexpected_err" ? "error" : context.level;

      args.client.logger[level](context.path, {
        ...context.fields,
        outcome,
        service,
        type: meta.type,
        path: context.path,
        durationMs: meta.durationMs,
        requestId: context.requestId,
        environment: args.environment,
        userPublicId: context.userPublicId,
        ...(context.steps.length > 0 ? { steps: context.steps } : {}),
      });
    },

    captureError(error: unknown, props?: LogProps) {
      const context = getLogContext();

      if (context) {
        context.hasCapturedError = true;
        context.level = "error";
      }

      const scrubbedProps = scrubLogProps(props);

      if (shouldPrettyPrint) {
        console.error(
          formatErrorBlock(error, {
            service,
            path: context?.path,
            requestId: context?.requestId,
            reason: typeof scrubbedProps.reason === "string" ? scrubbedProps.reason : undefined,
          }),
        );
      }

      if (!args.client) return;

      const { pgMeta, error: normalizedError } = normalizeErrorForCapture(error);
      const merged = {
        ...(context
          ? {
              path: context.path,
              requestId: context.requestId,
              userPublicId: context.userPublicId,
              ...context.fields,
              ...(context.steps.length > 0 ? { steps: context.steps } : {}),
            }
          : {}),
        ...scrubbedProps,
        ...pgMeta,
      };
      const distinctId = typeof merged.userPublicId === "string" ? merged.userPublicId : undefined;

      args.client.captureException(normalizedError, {
        distinctId,
        properties: { ...merged, service, environment: args.environment },
      });
    },
  };
}
