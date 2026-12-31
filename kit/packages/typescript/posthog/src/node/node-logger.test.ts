import { setLogContextStore, runWithLogContext, type LogContext } from "@bonsai-dev/observability";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AsyncLocalStorage } from "node:async_hooks";

import { createApiLogger } from "./create-api-logger";

describe("createApiLogger", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("pretty-prints via formatErrorBlock when prettyPrint is enabled even without a PostHog client", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    setLogContextStore(new AsyncLocalStorage<LogContext>());
    const apiLogger = createApiLogger({ client: null, service: "api", prettyPrint: true, environment: "development" });

    runWithLogContext({ requestId: "req_9", path: "orders.create", userPublicId: "usr_1" }, () => {
      apiLogger.captureError(new Error("boom"), { reason: "order_failed" });
    });

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]).toContain("[api:error] orders.create (reason=order_failed, requestId=req_9)");
    expect(spy.mock.calls[0]?.[0]).toContain("Error: boom");
  });

  it("normalizes Postgres/Drizzle errors before sending to PostHog and merges pgMeta into properties without params", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const captureException = vi.fn();
    const apiLogger = createApiLogger({
      service: "api",
      prettyPrint: false,
      environment: "production",
      client: {
        captureException,
        shutdown: vi.fn(async () => {}),
        logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
      },
    });

    const pgError = Object.assign(new Error('column "missing_col" does not exist'), {
      code: "42703",
      table: "order",
      column: "missing_col",
      detail: "Column lookup failed.",
      hint: 'Perhaps you meant "orders.status".',
    });
    const drizzleError = Object.assign(new Error('Failed query: select "missing_col" from "orders"."order"\nparams: [99]'), {
      params: [99],
      cause: pgError,
      query: 'select   "missing_col"\nfrom "orders"."order"\nwhere "id" = $1',
    });

    apiLogger.captureError(drizzleError, { reason: "db_failed" });

    expect(spy).not.toHaveBeenCalled();
    expect(captureException).toHaveBeenCalledTimes(1);

    const [capturedError, capturedOptions] = captureException.mock.calls[0] ?? [];

    expect(capturedError).toBeInstanceOf(Error);
    expect((capturedError as Error).name).toBe("PostgresError");
    expect((capturedError as Error).message).toBe('PG 42703: column "missing_col" does not exist');
    expect(capturedOptions).toEqual({
      distinctId: undefined,
      properties: {
        service: "api",
        pgCode: "42703",
        pgTable: "order",
        reason: "db_failed",
        pgColumn: "missing_col",
        environment: "production",
        pgHint: 'Perhaps you meant "orders.status".',
        sql: 'select "missing_col" from "orders"."order" where "id" = $1',
      },
    });
  });
});
