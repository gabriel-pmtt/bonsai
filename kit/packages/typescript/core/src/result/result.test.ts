import { describe, expect, it } from "vitest";

import { ResultError, isResultErr, isResultOk, result } from "./index";

describe("result", () => {
  it("wraps success values with optional message and description", () => {
    const res = result.ok({ id: 1 }, { message: "Saved", description: "Changes synced." });

    expect(res).toEqual({
      ok: true,
      data: { id: 1 },
      message: "Saved",
      description: "Changes synced.",
    });
    expect(isResultOk(res)).toBe(true);
    expect(isResultErr(res)).toBe(false);
  });

  it("wraps errors with literal reason, optional message, description, and fields", () => {
    const res = result.err("conflict", {
      message: "Already exists",
      fields: { email: "Taken" },
      description: "Try a different address.",
    });

    expect(res).toEqual({
      ok: false,
      error: "conflict",
      message: "Already exists",
      fields: { email: "Taken" },
      description: "Try a different address.",
    });
    expect(isResultErr(res)).toBe(true);
    expect(isResultOk(res)).toBe(false);
  });

  it("omits undefined optional metadata keys", () => {
    expect(result.ok({ id: 1 })).toEqual({ ok: true, data: { id: 1 } });
    expect(result.err("not_found")).toEqual({ ok: false, error: "not_found" });
  });

  it("rejects non-result values in type guards", () => {
    expect(isResultErr(null)).toBe(false);
    expect(isResultErr(["not_found", null])).toBe(false);
    expect(isResultErr({ ok: false })).toBe(false);
    expect(isResultOk({ ok: true })).toBe(false);
  });

  it("constructs ResultError with reason, message, description, and fields", () => {
    const error = new ResultError("conflict", {
      message: "Email conflict",
      description: "Use another email.",
      fields: { email: "Already exists" },
    });

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("ResultError");
    expect(error.reason).toBe("conflict");
    expect(error.message).toBe("Email conflict");
    expect(error.description).toBe("Use another email.");
    expect(error.fields).toEqual({ email: "Already exists" });
  });
});
