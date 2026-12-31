import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

import { createSesClient, isSesConfigured, type SesConfig, sendSesEmail, sesTransport } from "./index";

const BASE_CONFIG: SesConfig = {
  region: "us-east-1",
  accessKeyId: "AKIAIOSFODNN7EXAMPLE",
  from: "Acme <no-reply@example.com>",
  secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY",
};

const ENV_KEYS = [
  "AWS_SES_REGION",
  "AWS_SES_ACCESS_KEY_ID",
  "AWS_SES_SECRET_ACCESS_KEY",
  "EMAIL_FROM",
  "EMAIL_REPLY_TO",
  "AWS_SES_CONFIGURATION_SET",
] as const;

const savedEnv: Partial<Record<(typeof ENV_KEYS)[number], undefined | string>> = {};

beforeEach(() => {
  for (const key of ENV_KEYS) {
    savedEnv[key] = process.env[key];
    delete process.env[key];
  }
});

afterEach(() => {
  vi.restoreAllMocks();
  for (const key of ENV_KEYS) {
    const prev = savedEnv[key];
    if (prev === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = prev;
    }
  }
});

function mockFetchJson(body: unknown, status = 200) {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

describe("createSesClient", () => {
  it("sends a SigV4-signed SES v2 request with UTF-8 payload and returns messageId", async () => {
    const fetchSpy = mockFetchJson({ MessageId: "0100018f-message-id" });
    const client = createSesClient({
      ...BASE_CONFIG,
      replyTo: "support@example.com",
      configurationSetName: "transactional-default",
    });

    const res = await client.sendEmail({
      text: "WELCOME",
      to: "user@example.com",
      html: "<h1>Welcome</h1>",
      subject: "Verify your account",
    });

    expect(res).toEqual({ ok: true, data: { messageId: "0100018f-message-id" } });
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const request = fetchSpy.mock.calls[0]?.[0];
    expect(request).toBeInstanceOf(Request);

    const req = request as Request;
    expect(req.url).toBe("https://email.us-east-1.amazonaws.com/v2/email/outbound-emails");
    expect(req.method).toBe("POST");
    expect(req.headers.get("content-type")).toBe("application/json");
    expect(req.headers.get("authorization")).toMatch(/^AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE\/\d{8}\/us-east-1\/ses\/aws4_request/);
    expect(req.headers.get("x-amz-date")).toMatch(/^\d{8}T\d{6}Z$/);
    expect(req.signal).toBeInstanceOf(AbortSignal);

    const payload = JSON.parse(await req.text());
    expect(payload).toEqual({
      ReplyToAddresses: ["support@example.com"],
      ConfigurationSetName: "transactional-default",
      FromEmailAddress: "Acme <no-reply@example.com>",
      Destination: { ToAddresses: ["user@example.com"] },
      Content: {
        Simple: {
          Subject: { Charset: "UTF-8", Data: "Verify your account" },
          Body: {
            Text: { Data: "WELCOME", Charset: "UTF-8" },
            Html: { Charset: "UTF-8", Data: "<h1>Welcome</h1>" },
          },
        },
      },
    });
  });

  it("accepts array recipients and omits optional fields when unset", async () => {
    const fetchSpy = mockFetchJson({ MessageId: "msg-multi" });
    const client = createSesClient(BASE_CONFIG);

    const res = await client.sendEmail({
      text: "Confirmed",
      html: "<p>Confirmed</p>",
      subject: "Order confirmed",
      to: ["a@example.com", "b@example.com"],
    });

    expect(res).toEqual({ ok: true, data: { messageId: "msg-multi" } });

    const req = fetchSpy.mock.calls[0]?.[0] as Request;
    const payload = JSON.parse(await req.text());
    expect(payload.Destination).toEqual({ ToAddresses: ["a@example.com", "b@example.com"] });
    expect(payload.ReplyToAddresses).toBeUndefined();
    expect(payload.ConfigurationSetName).toBeUndefined();
  });

  it("parses lowercase `{ message }` JSON errors into `ses_send_failed`", async () => {
    mockFetchJson({ message: "Email address is not verified." }, 400);
    const client = createSesClient(BASE_CONFIG);

    const res = await client.sendEmail({
      text: "Hi",
      subject: "Hello",
      html: "<p>Hi</p>",
      to: "user@example.com",
    });

    expect(res).toEqual({
      ok: false,
      error: "ses_send_failed",
      message: "SES send failed (400): Email address is not verified.",
    });
  });

  it("parses PascalCase `{ Message }` JSON errors into `ses_send_failed`", async () => {
    mockFetchJson({ Message: "Maximum sending rate exceeded." }, 429);
    const client = createSesClient(BASE_CONFIG);

    const res = await client.sendEmail({
      text: "Hi",
      subject: "Hello",
      html: "<p>Hi</p>",
      to: "user@example.com",
    });

    expect(res).toEqual({
      ok: false,
      error: "ses_send_failed",
      message: "SES send failed (429): Maximum sending rate exceeded.",
    });
  });

  it("falls back to raw response text when error body is not JSON", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("Service Unavailable", { status: 503 }));
    const client = createSesClient(BASE_CONFIG);

    const res = await client.sendEmail({
      text: "Hi",
      subject: "Hello",
      html: "<p>Hi</p>",
      to: "user@example.com",
    });

    expect(res).toEqual({
      ok: false,
      error: "ses_send_failed",
      message: "SES send failed (503): Service Unavailable",
    });
  });

  it("returns `ses_send_failed` without throwing on network errors", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("connect ECONNREFUSED"));
    const client = createSesClient(BASE_CONFIG);

    const res = await client.sendEmail({
      text: "Hi",
      subject: "Hello",
      html: "<p>Hi</p>",
      to: "user@example.com",
    });

    expect(res).toEqual({
      ok: false,
      error: "ses_send_failed",
      message: "connect ECONNREFUSED",
    });
  });
});

describe("isSesConfigured and sendSesEmail", () => {
  it("returns false when any required env var is missing or blank", () => {
    expect(isSesConfigured()).toBe(false);

    process.env.AWS_SES_REGION = "us-east-1";
    process.env.AWS_SES_ACCESS_KEY_ID = "AKIAIOSFODNN7EXAMPLE";
    process.env.AWS_SES_SECRET_ACCESS_KEY = "secret";
    expect(isSesConfigured()).toBe(false);

    process.env.EMAIL_FROM = "   ";
    expect(isSesConfigured()).toBe(false);

    process.env.EMAIL_FROM = "Acme <no-reply@example.com>";
    expect(isSesConfigured()).toBe(true);
    expect(sesTransport.provider).toBe("ses");
    expect(sesTransport.isConfigured?.()).toBe(true);
  });

  it("returns `ses_not_configured` without calling fetch when env vars are missing", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const res = await sendSesEmail({
      text: "Hi",
      subject: "Hello",
      html: "<p>Hi</p>",
      to: "user@example.com",
    });

    expect(res).toEqual({
      ok: false,
      error: "ses_not_configured",
      message: "Amazon SES environment variables are not configured.",
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("delegates to SES client using env vars including optional replyTo and configurationSetName", async () => {
    process.env.AWS_SES_REGION = "eu-west-1";
    process.env.AWS_SES_ACCESS_KEY_ID = "AKIAIOSFODNN7EXAMPLE";
    process.env.AWS_SES_SECRET_ACCESS_KEY = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";
    process.env.EMAIL_FROM = "Acme <no-reply@example.com>";
    process.env.EMAIL_REPLY_TO = "help@example.com";
    process.env.AWS_SES_CONFIGURATION_SET = "prod-transactional";

    const fetchSpy = mockFetchJson({ MessageId: "env-msg-1" });

    const res = await sendSesEmail({
      text: "Reset",
      html: "<p>Reset</p>",
      to: "user@example.com",
      subject: "Reset password",
    });

    expect(res).toEqual({ ok: true, data: { messageId: "env-msg-1" } });

    const req = fetchSpy.mock.calls[0]?.[0] as Request;
    expect(req.url).toBe("https://email.eu-west-1.amazonaws.com/v2/email/outbound-emails");
    const payload = JSON.parse(await req.text());
    expect(payload.ReplyToAddresses).toEqual(["help@example.com"]);
    expect(payload.ConfigurationSetName).toBe("prod-transactional");
  });
});
