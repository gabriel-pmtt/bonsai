// Explicit-config Amazon SES v2 client factory (safe for tests, multi-account setups, and edge runtimes).
import { result } from "@bonsai-dev/core/result";
import { AwsClient } from "aws4fetch";

import type { EmailSendSuccess, EmailSendInput, EmailTransport } from "../index";

import { parseSesErrorMessage } from "./_private/client";

export type SesConfig = {
  configurationSetName?: string;
  secretAccessKey: string;
  accessKeyId: string;
  replyTo?: string;
  region: string;
  from: string;
};

export type SesSendError = "ses_send_failed";

export type SesClient = EmailTransport<SesSendError>;

const SEND_TIMEOUT_MS = 8_000;

/** Creates an Amazon SES v2 transport bound to explicit credentials (no `process.env` coupling). */
export function createSesClient(config: SesConfig): SesClient {
  const endpoint = `https://email.${config.region}.amazonaws.com/v2/email/outbound-emails`;
  // `aws4fetch` defaults to `retries: 10` with an un-abortable `setTimeout` backoff that bypasses `AbortSignal.timeout`.
  const client = new AwsClient({
    retries: 2,
    service: "ses",
    region: config.region,
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
  });

  return {
    provider: "ses",
    async sendEmail(input: EmailSendInput) {
      const toAddresses = normalizeAddressList(input.to);
      const replyToAddresses = normalizeAddressList(input.replyTo ?? config.replyTo);
      const configurationSetName = input.configurationSetName ?? config.configurationSetName;

      const payload = {
        Destination: { ToAddresses: toAddresses },
        FromEmailAddress: input.from ?? config.from,
        ...(replyToAddresses.length > 0 ? { ReplyToAddresses: replyToAddresses } : {}),
        ...(configurationSetName ? { ConfigurationSetName: configurationSetName } : {}),
        Content: {
          Simple: {
            Subject: { Charset: "UTF-8", Data: input.subject },
            Body: {
              Html: { Charset: "UTF-8", Data: input.html },
              Text: { Charset: "UTF-8", Data: input.text },
            },
          },
        },
      };

      try {
        const response = await client.fetch(endpoint, {
          method: "POST",
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
          headers: {
            "Content-Type": "application/json",
          },
        });

        if (!response.ok) {
          const detail = await parseSesErrorMessage(response);
          return result.err("ses_send_failed", {
            message: `SES send failed (${response.status}): ${detail}`,
          });
        }

        const data = (await response.json().catch(() => null)) as { MessageId?: unknown } | null;
        const messageId = typeof data?.MessageId === "string" && data.MessageId.length > 0 ? data.MessageId : null;

        return result.ok<EmailSendSuccess>({ messageId });
      } catch (error) {
        return result.err("ses_send_failed", {
          message: error instanceof Error ? error.message : String(error),
        });
      }
    },
  };
}

function normalizeAddressList(value: undefined | string[] | string): string[] {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}
