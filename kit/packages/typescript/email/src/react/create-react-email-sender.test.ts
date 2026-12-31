// Preload `react-dom/server` under the same `NODE_ENV` as `react` before tests toggle `NODE_ENV=production`.
import "react-dom/server";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { result } from "@bonsai-dev/core/result";
import { createElement } from "react";

import type { EmailSendInput, EmailTransport, EmailLogger } from "../index";

import { createReactEmailSender } from "./index";
import { sesTransport } from "../ses/index";

const ENV_KEYS = [
  "NODE_ENV",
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

function createMockLogger() {
  return {
    warn: vi.fn(),
    info: vi.fn(),
    captureError: vi.fn(),
  } satisfies EmailLogger;
}

function setConfiguredSesEnv() {
  process.env.AWS_SES_REGION = "us-east-1";
  process.env.AWS_SES_ACCESS_KEY_ID = "AKIAIOSFODNN7EXAMPLE";
  process.env.AWS_SES_SECRET_ACCESS_KEY = "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY";
  process.env.EMAIL_FROM = "Acme <no-reply@example.com>";
}

function mockFetchJson(body: unknown, status = 200) {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

describe("createReactEmailSender", () => {
  it("skips sending in non-production when transport reports unconfigured", async () => {
    process.env.NODE_ENV = "development";
    const logger = createMockLogger();
    const renderSpy = vi.fn();
    function WelcomeEmail() {
      renderSpy();
      return createElement("p", null, "Hello");
    }
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const sendEmail = createReactEmailSender({ logger, transport: sesTransport });
    const res = await sendEmail({
      subject: "Welcome",
      template: "welcome",
      react: createElement(WelcomeEmail),
      to: ["a@example.com", "b@example.com"],
    });

    expect(res).toEqual({
      ok: true,
      data: { skipped: true, messageId: null },
    });
    expect(renderSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith("email.skipped", {
      provider: "ses",
      recipientCount: 2,
      template: "welcome",
    });
    expect(logger.info).not.toHaveBeenCalled();
    expect(logger.captureError).not.toHaveBeenCalled();
  });

  it("returns ses_not_configured in production when sesTransport is unconfigured", async () => {
    process.env.NODE_ENV = "production";
    const logger = createMockLogger();
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const sendEmail = createReactEmailSender({ logger, transport: sesTransport });
    const res = await sendEmail({
      to: "user@example.com",
      subject: "Verify account",
      template: "verify-account",
      react: createElement("p", null, "Verify your account"),
    });

    expect(res).toEqual({
      ok: false,
      error: "ses_not_configured",
      message: "Amazon SES environment variables are not configured.",
    });
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.captureError).toHaveBeenCalledWith(expect.any(Error), {
      area: "email",
      provider: "ses",
      template: "verify-account",
      reason: "ses_not_configured",
    });
  });

  it("does not skip in development when allowDevSkip is false", async () => {
    process.env.NODE_ENV = "development";
    const logger = createMockLogger();

    const sendEmail = createReactEmailSender({ logger, allowDevSkip: false, transport: sesTransport });
    const res = await sendEmail({
      subject: "Invoice",
      template: "invoice",
      to: "user@example.com",
      react: createElement("p", null, "Invoice ready"),
    });

    expect(res).toEqual({
      ok: false,
      error: "ses_not_configured",
      message: "Amazon SES environment variables are not configured.",
    });
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it("captures render failures and returns email_render_failed without calling transport", async () => {
    const logger = createMockLogger();
    const renderError = new Error("Template exploded");
    const BrokenEmail = () => {
      throw renderError;
    };
    const sendEmailMock = vi.fn();
    const transport: EmailTransport = { provider: "ses", sendEmail: sendEmailMock };

    const sendEmail = createReactEmailSender({ logger, transport });
    const res = await sendEmail({
      subject: "Broken",
      to: "user@example.com",
      template: "broken-email",
      react: createElement(BrokenEmail),
    });

    expect(res).toEqual({
      ok: false,
      error: "email_render_failed",
      message: "Failed to render email template.",
    });
    expect(sendEmailMock).not.toHaveBeenCalled();
    expect(logger.captureError).toHaveBeenCalledWith(renderError, {
      area: "email",
      provider: "ses",
      template: "broken-email",
    });
    expect(logger.info).not.toHaveBeenCalled();
  });

  it("captures and bubbles transport failures as-is with the transport provider name", async () => {
    const logger = createMockLogger();
    const failure = result.err("resend_send_failed", {
      message: "Resend send failed (422): Invalid recipient.",
    });
    const transport: EmailTransport<"resend_send_failed"> = {
      provider: "resend",
      sendEmail: vi.fn().mockResolvedValue(failure),
    };

    const sendEmail = createReactEmailSender({ logger, transport });
    const res = await sendEmail({
      to: "user@example.com",
      subject: "Order confirmed",
      template: "order-confirmed",
      react: createElement("p", null, "Order #42 confirmed"),
    });

    expect(res).toBe(failure);
    expect(logger.captureError).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Resend send failed (422): Invalid recipient." }),
      {
        area: "email",
        provider: "resend",
        template: "order-confirmed",
        reason: "resend_send_failed",
      },
    );
    expect(logger.info).not.toHaveBeenCalled();
  });

  it("renders once, derives plain text, forwards optional fields, and logs email.sent on success", async () => {
    const logger = createMockLogger();
    const renderSpy = vi.fn();
    function OrderConfirmedEmail() {
      renderSpy();
      return createElement(
        "div",
        null,
        createElement("h1", null, "Welcome"),
        createElement("p", null, "Your order is confirmed."),
      );
    }
    const sendEmailMock = vi.fn().mockResolvedValue(result.ok({ messageId: "msg-123" }));
    const transport: EmailTransport = { provider: "custom", sendEmail: sendEmailMock };

    const sendEmail = createReactEmailSender({ logger, transport });
    const res = await sendEmail({
      to: "user@example.com",
      subject: "Order confirmed",
      template: "order-confirmed",
      replyTo: "support@example.com",
      from: "Orders <orders@example.com>",
      react: createElement(OrderConfirmedEmail),
      configurationSetName: "transactional-default",
    });

    expect(logger.captureError).not.toHaveBeenCalled();
    expect(res).toEqual({
      ok: true,
      data: { skipped: false, messageId: "msg-123" },
    });
    expect(renderSpy).toHaveBeenCalledTimes(1);
    expect(sendEmailMock).toHaveBeenCalledTimes(1);

    const callArg = sendEmailMock.mock.calls[0]?.[0] as EmailSendInput;
    expect(callArg.to).toBe("user@example.com");
    expect(callArg.subject).toBe("Order confirmed");
    expect(callArg.from).toBe("Orders <orders@example.com>");
    expect(callArg.replyTo).toBe("support@example.com");
    expect(callArg.configurationSetName).toBe("transactional-default");
    expect(callArg.html).toContain("<h1>Welcome</h1>");
    expect(callArg.html).toContain("<p>Your order is confirmed.</p>");
    expect(callArg.text).toContain("WELCOME");
    expect(callArg.text).toContain("Your order is confirmed.");

    expect(logger.info).toHaveBeenCalledWith("email.sent", {
      provider: "custom",
      messageId: "msg-123",
      template: "order-confirmed",
    });
  });

  it("dispatches via env-backed sesTransport when configured", async () => {
    setConfiguredSesEnv();
    const fetchSpy = mockFetchJson({ MessageId: "env-msg-99" });
    const logger = createMockLogger();

    const sendEmail = createReactEmailSender({ logger, transport: sesTransport });
    const res = await sendEmail({
      to: "user@example.com",
      subject: "Reset password",
      template: "reset-password",
      react: createElement("p", null, "Click to reset"),
    });

    expect(res).toEqual({
      ok: true,
      data: { skipped: false, messageId: "env-msg-99" },
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith("email.sent", {
      provider: "ses",
      messageId: "env-msg-99",
      template: "reset-password",
    });
  });
});
