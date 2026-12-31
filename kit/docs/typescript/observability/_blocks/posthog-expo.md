## PostHog — Expo (`@bonsai-dev/posthog/expo`)

- **Instantiate once in `src/lib/`:** create the mobile logger via `createExpoLogger({ serviceName, apiKey?, host?, environment?, prettyPrint? })` from `@bonsai-dev/posthog/expo` (requires `posthog-react-native` and `expo-constants`; automatically disables native crash autocapture in Expo Go `StoreClient` builds and scrubs sensitive log properties).
- **Identity & route tracking:** call `logger.identifyUser(userPublicId | null)` when auth state resolves (resets stale persisted identity on cold start when `null`) and `logger.setRoute(pathname)` on navigation changes so `before_send` attaches `service`, `environment`, and `route` to all events and exceptions.
- **Capture & flush:** use `logger.info`, `logger.warn`, `logger.captureError`, and `await logger.flush()` on background/exit transitions.
