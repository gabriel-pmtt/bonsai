// Reusable Expo / React Native PostHog logger with Expo Go StoreClient guard, scrubbing, identity reset, and route tracking.
import {
  type LogAttributeValue,
  type ClientLogger,
  logDevClientError,
  normalizeError,
  type LogProps,
  scrubLogProps,
} from "@bonsai-dev/observability";
import Constants, { ExecutionEnvironment } from "expo-constants";
import PostHog from "posthog-react-native";

const DEFAULT_POSTHOG_HOST = "https://us.i.posthog.com";

export type ExpoPostHogClient = {
  captureException: (error: unknown, additionalProperties?: Record<string, LogAttributeValue>) => void;
  capture: (event: string, properties?: Record<string, LogAttributeValue>) => void;
  identify: (distinctId: string) => void;
  flush: () => Promise<void>;
  reset: () => void;
};

export type ExpoLoggerConfig = {
  apiKey?: string | null;
  prettyPrint?: boolean;
  environment?: string;
  serviceName: string;
  host?: string;
};

export type ExpoLogger = ClientLogger;

/** Creates a PostHog logger for Expo / React Native apps with Expo Go crash-capture guards and automatic super properties. */
export function createExpoLogger(config: ExpoLoggerConfig): ExpoLogger {
  const service = config.serviceName.trim() || "app-mobile";
  const environment = config.environment?.trim() || "development";
  const apiKey = config.apiKey?.trim();
  const isNativeBuild = isNativeExecutionEnvironment(Constants.executionEnvironment);

  let currentRoute: string | null = null;

  const client: ExpoPostHogClient | null = apiKey
    ? new PostHog(apiKey, {
        host: config.host?.trim() || DEFAULT_POSTHOG_HOST,
        errorTracking: {
          autocapture: {
            console: [],
            unhandledRejections: true,
            uncaughtExceptions: isNativeBuild,
          },
        },
        before_send: (event) => {
          if (!event) return event;

          return {
            ...event,
            properties: {
              service,
              environment,
              ...(currentRoute ? { route: currentRoute } : {}),
              ...event.properties,
            },
          };
        },
      })
    : null;

  let identifiedUserId: undefined | string | null = undefined;

  const buildProps = (props?: LogProps): Record<string, LogAttributeValue> => ({
    service,
    environment,
    ...(currentRoute ? { route: currentRoute } : {}),
    ...scrubLogProps(props),
  });

  return {
    async flush() {
      if (!client) return;

      await client.flush();
    },

    setRoute(route: string | null) {
      currentRoute = route?.trim() || null;
    },

    info(event: string, props?: LogProps) {
      if (!client) return;

      client.capture(event, { ...buildProps(props), level: "info" });
    },

    warn(event: string, props?: LogProps) {
      if (!client) return;

      client.capture(event, { ...buildProps(props), level: "warn" });
    },

    identifyUser(userPublicId: string | null) {
      if (!client) return;

      if (!userPublicId) {
        if (identifiedUserId === null) return;

        identifiedUserId = null;
        client.reset();

        return;
      }

      if (identifiedUserId === userPublicId) return;

      identifiedUserId = userPublicId;
      client.identify(userPublicId);
    },

    captureError(error: unknown, props?: LogProps) {
      const scrubbedProps = scrubLogProps(props);

      logDevClientError(error, {
        service,
        enabled: config.prettyPrint,
        path: currentRoute ?? undefined,
        reason: typeof scrubbedProps.reason === "string" ? scrubbedProps.reason : undefined,
      });

      if (!client) return;

      client.captureException(normalizeError(error), {
        service,
        environment,
        ...(currentRoute ? { route: currentRoute } : {}),
        ...scrubbedProps,
      });
    },
  };
}

function isNativeExecutionEnvironment(executionEnvironment: undefined | string) {
  return (
    executionEnvironment === ExecutionEnvironment.Standalone || executionEnvironment === ExecutionEnvironment.Bare
  );
}
