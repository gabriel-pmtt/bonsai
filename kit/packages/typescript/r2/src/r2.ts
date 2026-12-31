import { createR2Client, type R2Config } from "./create-r2-client";
// Environment-backed Cloudflare R2 helpers reading `R2_*` env vars (convenience wrappers around `createR2Client`).
import { formatPublicUrl, readR2Config } from "./_private/client";

let cachedEnvClient: { client: ReturnType<typeof createR2Client>; key: string } | null = null;

/** Returns `true` when all required `R2_*` environment variables are present. */
export function isR2Configured() {
  return readR2Config() !== null;
}

/** Returns the full public URL for an R2 object key (passes through already-absolute HTTP(S) URLs unchanged). */
export function getPublicUrl(key: string) {
  return formatPublicUrl(process.env.R2_PUBLIC_URL ?? "", key);
}

/** Uploads `body` to Cloudflare R2 under `key` with immutable 1-year `Cache-Control` headers. */
export async function uploadObject(args: { contentType: string; body: Uint8Array; key: string }) {
  return requireEnvClient().uploadObject(args);
}

/** Validates ownership and folder prefix, then promotes a `temp/` upload to a new permanent key via R2 CopyObject. */
export async function promoteObject(args: { expectedFolder: string; userPublicId: string; key: string }) {
  return requireEnvClient().promoteObject(args);
}

/** Deletes the given R2 object keys in parallel (best-effort; ignores 404s and unconfigured environments). */
export async function deleteObjects(keys: string[]) {
  if (keys.length === 0) return;

  const config = readR2Config();
  if (!config) return;

  await getEnvClient(config).deleteObjects(keys);
}

function requireEnvClient() {
  const config = readR2Config();
  if (!config) throw new Error("Cloudflare R2 environment variables are not configured.");

  return getEnvClient(config);
}

function getEnvClient(config: R2Config) {
  const key = `${config.accountId}:${config.accessKeyId}:${config.secretAccessKey}:${config.bucket}:${config.publicUrl}`;
  if (cachedEnvClient && cachedEnvClient.key === key) return cachedEnvClient.client;

  const client = createR2Client(config);
  cachedEnvClient = { key, client };
  return client;
}
