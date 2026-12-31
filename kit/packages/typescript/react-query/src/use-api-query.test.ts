import { ResultError } from "@bonsai-dev/core/result";
import { describe, expect, it } from "vitest";

import { shouldRetryApiQuery } from "./use-api-query";

describe("shouldRetryApiQuery", () => {
  it("never retries ResultError business refusals", () => {
    expect(shouldRetryApiQuery(0, new ResultError("order_not_found"))).toBe(false);
  });

  it("never retries tRPC errors carrying data.code or data.httpStatus >= 400", () => {
    const trpcInternal = Object.assign(new Error("Internal server error"), {
      data: { httpStatus: 500, code: "INTERNAL_SERVER_ERROR" },
    });
    const trpcBadRequest = Object.assign(new Error("Invalid input"), {
      data: { code: "BAD_REQUEST" },
    });
    const trpcShapeOnly = Object.assign(new Error("Unauthorized"), {
      shape: { data: { httpStatus: 401, code: "UNAUTHORIZED" } },
    });

    expect(shouldRetryApiQuery(0, trpcInternal)).toBe(false);
    expect(shouldRetryApiQuery(0, trpcBadRequest)).toBe(false);
    expect(shouldRetryApiQuery(0, trpcShapeOnly)).toBe(false);
  });

  it("never retries HTTP 4xx and 5xx errors across status, statusCode, response, and meta.response", () => {
    expect(shouldRetryApiQuery(0, Object.assign(new Error("Not found"), { status: 404 }))).toBe(false);
    expect(shouldRetryApiQuery(0, Object.assign(new Error("Server error"), { statusCode: 500 }))).toBe(false);
    expect(shouldRetryApiQuery(0, Object.assign(new Error("Bad gateway"), { response: { status: 502 } }))).toBe(false);
    expect(
      shouldRetryApiQuery(0, Object.assign(new Error("Forbidden"), { meta: { response: { status: 403 } } })),
    ).toBe(false);
  });

  it("retries genuine network/offline failures up to 3 times", () => {
    const networkError = new TypeError("Failed to fetch");

    expect(shouldRetryApiQuery(0, networkError)).toBe(true);
    expect(shouldRetryApiQuery(1, networkError)).toBe(true);
    expect(shouldRetryApiQuery(2, networkError)).toBe(true);
    expect(shouldRetryApiQuery(3, networkError)).toBe(false);
  });

  it("retries tRPC network wrappers without data.code or HTTP status", () => {
    const trpcOffline = Object.assign(new Error("Failed to fetch"), {
      meta: {},
      data: undefined,
    });

    expect(shouldRetryApiQuery(0, trpcOffline)).toBe(true);
    expect(shouldRetryApiQuery(3, trpcOffline)).toBe(false);
  });
});
