import { afterEach, describe, expect, it, vi } from "vitest";

import { createR2Client } from "./create-r2-client";

const TEST_CONFIG = {
  bucket: "orders-media",
  accountId: "acct-1234",
  accessKeyId: "AKIAEXAMPLE",
  secretAccessKey: "secret-key-example",
  publicUrl: "https://cdn.example.com/",
};

describe("createR2Client", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("formats public URLs and passes absolute URLs through unchanged", () => {
    const client = createR2Client(TEST_CONFIG);

    expect(client.getPublicUrl("orders/usr_1/photo.webp")).toBe("https://cdn.example.com/orders/usr_1/photo.webp");
    expect(client.getPublicUrl("https://other.example.com/a.webp")).toBe("https://other.example.com/a.webp");
  });

  it("uploads objects with immutable cache headers and throws on non-2xx responses", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const client = createR2Client(TEST_CONFIG);
    const body = new Uint8Array([1, 2, 3]);
    const res = await client.uploadObject({ body, contentType: "image/webp", key: "temp/orders/usr_1/a.webp" });

    expect(res).toEqual({
      key: "temp/orders/usr_1/a.webp",
      url: "https://cdn.example.com/temp/orders/usr_1/a.webp",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const req = fetchMock.mock.calls[0]?.[0] as Request;
    expect(req.method).toBe("PUT");
    expect(req.url).toBe("https://acct-1234.r2.cloudflarestorage.com/orders-media/temp/orders/usr_1/a.webp");
    expect(req.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");

    fetchMock.mockResolvedValueOnce(new Response("AccessDenied", { status: 403 }));
    await expect(client.uploadObject({ body, key: "a.webp", contentType: "image/webp" })).rejects.toThrow(
      "R2 upload failed (403): AccessDenied",
    );
  });

  it("validates keys on promoteObject and handles 404, 200 XML errors, and success", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const client = createR2Client(TEST_CONFIG);

    expect(
      await client.promoteObject({
        userPublicId: "usr_1",
        expectedFolder: "orders",
        key: "temp/orders/usr_2/photo.webp",
      }),
    ).toEqual({ ok: false, code: "invalid_key" });
    expect(
      await client.promoteObject({
        userPublicId: "usr_1",
        expectedFolder: "orders",
        key: "temp/orders/usr_1/../escape.webp",
      }),
    ).toEqual({ ok: false, code: "invalid_key" });
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));
    expect(
      await client.promoteObject({
        userPublicId: "usr_1",
        expectedFolder: "orders",
        key: "temp/orders/usr_1/photo.webp",
      }),
    ).toEqual({ ok: false, code: "not_found" });

    fetchMock.mockResolvedValueOnce(new Response("<Error><Code>InternalError</Code></Error>", { status: 200 }));
    await expect(
      client.promoteObject({
        userPublicId: "usr_1",
        expectedFolder: "orders",
        key: "temp/orders/usr_1/photo.webp",
      }),
    ).rejects.toThrow("R2 promote failed (200 XML error)");

    fetchMock.mockResolvedValueOnce(new Response("<CopyObjectResult></CopyObjectResult>", { status: 200 }));
    const promoted = await client.promoteObject({
      userPublicId: "usr_1",
      expectedFolder: "orders",
      key: "temp/orders/usr_1/photo.webp",
    });
    expect(promoted.ok).toBe(true);
    if (promoted.ok) {
      expect(promoted.key).toMatch(/^orders\/usr_1\/[A-Za-z0-9_-]+\.webp$/);
      expect(promoted.url).toBe(`https://cdn.example.com/${promoted.key}`);
    }
  });

  it("ignores 404s and logs HTTP failures and thrown network errors in deleteObjects", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url.endsWith("/orders/missing.webp")) return new Response(null, { status: 404 });
      if (url.endsWith("/orders/forbidden.webp")) return new Response(null, { status: 403 });
      throw new Error("network down");
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = createR2Client(TEST_CONFIG);
    await client.deleteObjects(["orders/missing.webp", "orders/forbidden.webp", "orders/timeout.webp"]);

    expect(errorSpy).toHaveBeenCalledTimes(2);
    expect(errorSpy).toHaveBeenCalledWith("[r2] failed to delete orders/forbidden.webp: 403");
    expect(errorSpy).toHaveBeenCalledWith("[r2] failed to delete orders/timeout.webp: network down");
  });
});
