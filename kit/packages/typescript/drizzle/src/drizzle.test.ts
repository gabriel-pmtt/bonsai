import { describe, expect, it } from "vitest";

import { isUniqueViolation } from "./index";

describe("isUniqueViolation", () => {
  it("detects direct Postgres 23505 errors", () => {
    expect(isUniqueViolation({ code: "23505", constraint: "user_email_unique" })).toBe(true);
    expect(isUniqueViolation({ code: "23505", constraint: "user_email_unique" }, "user_email_unique")).toBe(true);
    expect(isUniqueViolation({ code: "23505", constraint: "user_email_unique" }, "other_constraint")).toBe(false);
  });

  it("detects Drizzle-wrapped cause errors", () => {
    const wrapped = new Error("query failed", { cause: { code: "23505", constraint: "order_slug_key" } });

    expect(isUniqueViolation(wrapped, "order_slug_key")).toBe(true);
  });

  it("returns false for non-unique errors", () => {
    expect(isUniqueViolation({ code: "23503" })).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
  });
});
