import { describe, expect, it } from "vitest";

import { scrubLogProps } from "./scrub-log-props";

describe("scrubLogProps", () => {
  it("redacts sensitive keys including international PII and secrets", () => {
    const scrubbed = scrubLogProps({
      orderId: "ord_123",
      password: "secret",
      ssn: "123-45-6789",
      nested: { jwt: "tok", safe: true, apiKey: "abc" },
    });

    expect(scrubbed).toEqual({
      ssn: "[REDACTED]",
      orderId: "ord_123",
      password: "[REDACTED]",
      nested: { safe: true, jwt: "[REDACTED]", apiKey: "[REDACTED]" },
    });
  });

  it("handles circular references without blowing up", () => {
    const node: Record<string, unknown> = { name: "root" };
    node.self = node;

    expect(scrubLogProps(node)).toEqual({ name: "root", self: "[CIRCULAR]" });
  });

  it("serializes Error values instead of collapsing them to empty objects", () => {
    const err = Object.assign(new TypeError("invalid token"), { code: "ERR_INVALID", apiKey: "secret-123" });

    expect(scrubLogProps({ err })).toEqual({
      err: {
        name: "TypeError",
        code: "ERR_INVALID",
        apiKey: "[REDACTED]",
        message: "invalid token",
      },
    });
  });
});
