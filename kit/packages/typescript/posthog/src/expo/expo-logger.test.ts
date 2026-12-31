import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  reset: vi.fn(),
  capture: vi.fn(),
  identify: vi.fn(),
  captureException: vi.fn(),
  flush: vi.fn(async () => {}),
  executionEnvironment: "storeClient" as string,
  capturedApiKey: undefined as undefined | string,
  capturedOptions: undefined as Record<string, unknown> | undefined,
}));

vi.mock("expo-constants", () => ({
  default: {
    get executionEnvironment() {
      return state.executionEnvironment;
    },
  },
  ExecutionEnvironment: {
    Bare: "bare",
    Standalone: "standalone",
    StoreClient: "storeClient",
  },
}));

vi.mock("posthog-react-native", () => ({
  default: class MockPostHog {
    captureException = state.captureException;

    identify = state.identify;
    capture = state.capture;
    reset = state.reset;
    flush = state.flush;
    constructor(apiKey: string, options?: Record<string, unknown>) {
      state.capturedApiKey = apiKey;
      state.capturedOptions = options;
    }
  },
}));

import { createExpoLogger } from "./create-expo-logger";

describe("createExpoLogger", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    state.executionEnvironment = "storeClient";
    state.capturedApiKey = undefined;
    state.capturedOptions = undefined;
    state.capture.mockClear();
    state.captureException.mockClear();
    state.identify.mockClear();
    state.reset.mockClear();
    state.flush.mockClear();
  });

  it("disables native uncaughtExceptions in Expo Go (StoreClient) and enables them in Standalone/Bare builds", () => {
    createExpoLogger({ apiKey: "phc_test", serviceName: "mobile-app" });
    expect(state.capturedOptions?.errorTracking).toEqual({
      autocapture: { console: [], uncaughtExceptions: false, unhandledRejections: true },
    });

    state.executionEnvironment = "standalone";
    createExpoLogger({ apiKey: "phc_test", serviceName: "mobile-app" });
    expect(state.capturedOptions?.errorTracking).toEqual({
      autocapture: { console: [], uncaughtExceptions: true, unhandledRejections: true },
    });

    state.executionEnvironment = "bare";
    createExpoLogger({ apiKey: "phc_test", serviceName: "mobile-app" });
    expect(state.capturedOptions?.errorTracking).toEqual({
      autocapture: { console: [], uncaughtExceptions: true, unhandledRejections: true },
    });
  });

  it("resets stale persisted identity on cold-start identifyUser(null) and deduplicates subsequent calls", () => {
    const logger = createExpoLogger({ apiKey: "phc_test", serviceName: "mobile-app" });

    logger.identifyUser(null);
    logger.identifyUser(null);
    expect(state.reset).toHaveBeenCalledTimes(1);

    logger.identifyUser("usr_1");
    logger.identifyUser("usr_1");
    expect(state.identify).toHaveBeenCalledTimes(1);
    expect(state.identify).toHaveBeenCalledWith("usr_1");

    logger.identifyUser(null);
    expect(state.reset).toHaveBeenCalledTimes(2);
  });

  it("scrubs secrets, normalizes errors, attaches route + super properties, and flushes", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const logger = createExpoLogger({
      apiKey: "phc_test",
      prettyPrint: false,
      environment: "staging",
      serviceName: "mobile-app",
    });

    logger.setRoute("/orders/123");
    logger.info("order.viewed", { orderId: "ord_1", token: "secret-jwt" });
    logger.warn("order.slow", { durationMs: 900 });
    logger.captureError("raw string failure", { password: "p@ss", reason: "sync_failed" });
    await logger.flush();

    expect(state.capture).toHaveBeenNthCalledWith(1, "order.viewed", {
      level: "info",
      orderId: "ord_1",
      token: "[REDACTED]",
      route: "/orders/123",
      service: "mobile-app",
      environment: "staging",
    });
    expect(state.capture).toHaveBeenNthCalledWith(2, "order.slow", {
      level: "warn",
      durationMs: 900,
      route: "/orders/123",
      service: "mobile-app",
      environment: "staging",
    });
    expect(state.captureException).toHaveBeenCalledTimes(1);
    expect(state.captureException.mock.calls[0]?.[0]).toBeInstanceOf(Error);
    expect(state.captureException.mock.calls[0]?.[1]).toEqual({
      route: "/orders/123",
      service: "mobile-app",
      reason: "sync_failed",
      environment: "staging",
      password: "[REDACTED]",
    });
    expect(state.flush).toHaveBeenCalledTimes(1);

    const beforeSend = state.capturedOptions?.before_send as (event: Record<string, unknown>) => Record<string, unknown>;
    const enriched = beforeSend({ event: "$exception", properties: { custom: true } });

    expect(enriched.properties).toEqual({
      custom: true,
      route: "/orders/123",
      service: "mobile-app",
      environment: "staging",
    });
  });

  it("acts as a safe no-op for PostHog calls when apiKey is missing while still printing dev error blocks", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const logger = createExpoLogger({ prettyPrint: true, serviceName: "mobile-app" });

    logger.setRoute("/home");
    logger.identifyUser("usr_1");
    logger.info("app.open");
    logger.warn("app.warn");
    logger.captureError(new Error("local boom"), { reason: "sync_failed" });
    await logger.flush();

    expect(state.capturedApiKey).toBeUndefined();
    expect(state.capture).not.toHaveBeenCalled();
    expect(state.captureException).not.toHaveBeenCalled();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]).toContain("[mobile-app:error] /home (reason=sync_failed)");
    expect(spy.mock.calls[0]?.[0]).toContain("Error: local boom");
  });
});
