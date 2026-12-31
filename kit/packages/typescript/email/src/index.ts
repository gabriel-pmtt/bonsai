// Provider-agnostic transactional email transport and logger contracts (`@bonsai-dev/email`).
import type { Result } from "@bonsai-dev/core/result";

export type EmailSendInput = {
  configurationSetName?: string;
  replyTo?: string[] | string;
  to: string[] | string;
  subject: string;
  from?: string;
  html: string;
  text: string;
};

export type EmailSendSuccess = {
  messageId: string | null;
};

/** Provider-agnostic email transport contract implemented by adapters (e.g. Amazon SES, Resend, SMTP). */
export type EmailTransport<E extends string = string> = {
  sendEmail: (input: EmailSendInput) => Promise<Result<EmailSendSuccess, E>>;
  isConfigured?: () => boolean;
  provider: string;
};

/** Minimal structural logger compatible with `@bonsai-dev/observability`'s `StructuredLogger`. */
export type EmailLogger = {
  captureError?: (error: unknown, props?: Record<string, unknown>) => void;
  info?: (event: string, props?: Record<string, unknown>) => void;
  warn?: (event: string, props?: Record<string, unknown>) => void;
};
