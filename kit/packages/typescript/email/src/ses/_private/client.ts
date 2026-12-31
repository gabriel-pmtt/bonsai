// Internal Amazon SES configuration reader and HTTP error parsing helpers.

export type EnvSesConfig = {
  configurationSetName?: string;
  secretAccessKey: string;
  accessKeyId: string;
  replyTo?: string;
  region: string;
  from: string;
};

export function readSesConfig(): EnvSesConfig | null {
  const region = process.env.AWS_SES_REGION?.trim();
  const accessKeyId = process.env.AWS_SES_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.AWS_SES_SECRET_ACCESS_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim();

  if (!region || !accessKeyId || !secretAccessKey || !from) {
    return null;
  }

  const replyTo = process.env.EMAIL_REPLY_TO?.trim();
  const configurationSetName = process.env.AWS_SES_CONFIGURATION_SET?.trim();

  return {
    from,
    region,
    accessKeyId,
    secretAccessKey,
    ...(replyTo ? { replyTo } : {}),
    ...(configurationSetName ? { configurationSetName } : {}),
  };
}

export async function parseSesErrorMessage(response: Response): Promise<string> {
  const raw = await response.text().catch(() => "");
  const trimmed = raw.trim();

  if (!trimmed) {
    return `HTTP ${response.status}`;
  }

  try {
    const parsed = JSON.parse(trimmed) as { Message?: unknown; message?: unknown };
    const message = typeof parsed.message === "string" ? parsed.message : parsed.Message;
    if (typeof message === "string" && message.trim().length > 0) {
      return message.trim();
    }
  } catch {
    // Non-JSON response body; fall back to raw text snippet below.
  }

  return trimmed.slice(0, 200);
}
