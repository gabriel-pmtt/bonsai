// Provider-agnostic React Email dispatcher factory (`@bonsai-dev/email/react`).
import type { ReactElement } from "react";

import { toPlainText, render } from "@react-email/render";
import { result } from "@bonsai-dev/core/result";

import type { EmailSendInput, EmailTransport, EmailLogger } from "../index";

export type CreateReactEmailSenderOptions<E extends string = string> = {
  transport: EmailTransport<E>;
  /** Skip sending in non-production environments when the transport reports `isConfigured() === false`. Defaults to `true`. */
  allowDevSkip?: boolean;
  logger?: EmailLogger;
};

export type ReactEmailSendInput = {
  configurationSetName?: string;
  replyTo?: string[] | string;
  to: string[] | string;
  react: ReactElement;
  template: string;
  subject: string;
  from?: string;
};

export type ReactEmailSendSuccess =
  | { messageId: string | null; skipped: false }
  | { messageId: null; skipped: true };

/**
 * Creates a provider-agnostic server email dispatcher that renders a React Email template once (HTML + plain text),
 * dispatches via the configured `EmailTransport`, logs structured outcomes, and propagates `Result` errors.
 */
export function createReactEmailSender<E extends string = string>(options: CreateReactEmailSenderOptions<E>) {
  return (input: ReactEmailSendInput) => sendReactEmail(input, options);
}

async function sendReactEmail<E extends string>(
  input: ReactEmailSendInput,
  options: CreateReactEmailSenderOptions<E>,
) {
  const { logger, transport, allowDevSkip = true } = options;

  if (shouldSkipInDev(transport, allowDevSkip)) {
    logger?.warn?.("email.skipped", {
      template: input.template,
      provider: transport.provider,
      recipientCount: Array.isArray(input.to) ? input.to.length : 1,
    });
    return result.ok<ReactEmailSendSuccess>({ skipped: true, messageId: null });
  }

  const rendered = await renderTemplate(input, transport.provider, logger);
  if (!rendered.ok) return rendered;

  const res = await transport.sendEmail(buildSendInput(input, rendered.data));
  if (!res.ok) {
    logger?.captureError?.(new Error(res.message ?? res.error), {
      area: "email",
      reason: res.error,
      template: input.template,
      provider: transport.provider,
    });
    return res;
  }

  logger?.info?.("email.sent", {
    template: input.template,
    provider: transport.provider,
    messageId: res.data.messageId,
  });
  return result.ok<ReactEmailSendSuccess>({
    skipped: false,
    messageId: res.data.messageId,
  });
}

function shouldSkipInDev<E extends string>(transport: EmailTransport<E>, allowDevSkip: boolean): boolean {
  return Boolean(
    allowDevSkip && transport.isConfigured && !transport.isConfigured() && process.env.NODE_ENV !== "production",
  );
}

async function renderTemplate(input: ReactEmailSendInput, provider: string, logger?: EmailLogger) {
  try {
    const html = await render(input.react);
    const text = toPlainText(html);
    return result.ok({ html, text });
  } catch (error) {
    logger?.captureError?.(error, {
      provider,
      area: "email",
      template: input.template,
    });
    return result.err("email_render_failed", {
      message: "Failed to render email template.",
    });
  }
}

function buildSendInput(input: ReactEmailSendInput, rendered: { html: string; text: string }): EmailSendInput {
  return {
    to: input.to,
    html: rendered.html,
    text: rendered.text,
    subject: input.subject,
    ...(input.from !== undefined ? { from: input.from } : {}),
    ...(input.replyTo !== undefined ? { replyTo: input.replyTo } : {}),
    ...(input.configurationSetName !== undefined ? { configurationSetName: input.configurationSetName } : {}),
  };
}
