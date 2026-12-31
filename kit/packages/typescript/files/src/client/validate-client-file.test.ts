import { describe, expect, it } from "vitest";

import { type ClientFilePolicy, IMAGE_MIME_TYPES } from "../index";
import { validateClientFile } from "./validate-client-file";

const POLICY: ClientFilePolicy = {
  maxBytes: 5 * 1024 * 1024,
  allowedMimeTypes: IMAGE_MIME_TYPES,
};

describe("validateClientFile", () => {
  it("accepts a valid browser File-like object", () => {
    const res = validateClientFile({ policy: POLICY, file: { size: 1024, type: "image/jpeg" } });
    expect(res).toEqual({ ok: true });
  });

  it("accepts a valid Expo picker asset with mimeType and fileSize", () => {
    const res = validateClientFile({ policy: POLICY, file: { fileSize: 2048, mimeType: "image/webp" } });
    expect(res).toEqual({ ok: true });
  });

  it("enforces empty and max-size checks on Expo picker assets using fileSize", () => {
    expect(validateClientFile({ policy: POLICY, file: { fileSize: 0, mimeType: "image/jpeg" } })).toMatchObject({
      ok: false,
      code: "empty_file",
    });

    expect(
      validateClientFile({ policy: POLICY, file: { mimeType: "image/jpeg", fileSize: POLICY.maxBytes + 1 } }),
    ).toMatchObject({
      ok: false,
      code: "file_too_large",
    });
  });

  it("normalizes MIME casing and whitespace", () => {
    const res = validateClientFile({ policy: POLICY, file: { size: 512, type: " Image/PNG " } });
    expect(res).toEqual({ ok: true });
  });

  it("rejects empty files", () => {
    const res = validateClientFile({ policy: POLICY, file: { size: 0, type: "image/jpeg" } });
    expect(res).toMatchObject({ ok: false, code: "empty_file" });
  });

  it("rejects oversized files", () => {
    const res = validateClientFile({ policy: POLICY, file: { type: "image/jpeg", size: POLICY.maxBytes + 1 } });
    expect(res).toMatchObject({ ok: false, code: "file_too_large" });
  });

  it("rejects unsupported or missing MIME types", () => {
    expect(validateClientFile({ policy: POLICY, file: { size: 100, type: "application/pdf" } })).toMatchObject({
      ok: false,
      code: "unsupported_type",
    });

    expect(validateClientFile({ policy: POLICY, file: { type: "", size: 100 } })).toMatchObject({
      ok: false,
      code: "unsupported_type",
    });
  });
});
