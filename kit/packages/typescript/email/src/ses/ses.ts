// Environment-backed Amazon SES v2 helpers and transport reading `AWS_SES_*` and `EMAIL_*` env vars.
import { result } from "@bonsai-dev/core/result";

import type { EmailSendInput, EmailTransport } from "../index";

import { type SesSendError, createSesClient, type SesClient, type SesConfig } from "./create-ses-client";
import { readSesConfig } from "./_private/client";

export type SesEnvError = "ses_not_configured" | SesSendError;

let cachedEnvClient: { client: SesClient; key: string } | null = null;

/** Returns `true` when all required Amazon SES environment variables are present. */
export function isSesConfigured(): boolean {
  return readSesConfig() !== null;
}

/** Sends a transactional email using environment-backed Amazon SES credentials. */
export async function sendSesEmail(input: EmailSendInput) {
  const config = readSesConfig();
  if (!config) {
    return result.err("ses_not_configured", {
      message: "Amazon SES environment variables are not configured.",
    });
  }

  return getEnvClient(config).sendEmail(input);
}

/** Ready-to-use env-backed Amazon SES transport implementing `EmailTransport`. */
export const sesTransport: EmailTransport<SesEnvError> = {
  provider: "ses",
  sendEmail: sendSesEmail,
  isConfigured: isSesConfigured,
};

function getEnvClient(config: SesConfig) {
  const key = [
    config.region,
    config.accessKeyId,
    config.secretAccessKey,
    config.from,
    config.replyTo ?? "",
    config.configurationSetName ?? "",
  ].join(":");

  if (cachedEnvClient && cachedEnvClient.key === key) return cachedEnvClient.client;

  const client = createSesClient(config);
  cachedEnvClient = { key, client };
  return client;
}
