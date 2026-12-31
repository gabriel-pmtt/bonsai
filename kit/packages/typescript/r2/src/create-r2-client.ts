// Explicit-config Cloudflare R2 client factory (safe for tests, multi-bucket setups, and edge runtimes).
import { AwsClient } from "aws4fetch";
import { nanoid } from "nanoid";

import { formatPublicUrl, encodeR2Key } from "./_private/client";

export type R2Config = {
  secretAccessKey: string;
  accessKeyId: string;
  accountId: string;
  publicUrl: string;
  bucket: string;
};

const UPLOAD_TIMEOUT_MS = 25_000;
const DELETE_TIMEOUT_MS = 10_000;
const TEMP_PREFIX = "temp/";
const SAFE_FILENAME_RE = /^[A-Za-z0-9_-]+\.[a-z0-9]+$/;

/** Creates a Cloudflare R2 client bound to explicit credentials (no `process.env` coupling). */
export function createR2Client(config: R2Config) {
  const normalizedPublicUrl = config.publicUrl.trim().replace(/\/$/, "");
  // `aws4fetch` defaults to `retries: 10` with an un-abortable `setTimeout` backoff that bypasses `AbortSignal.timeout`.
  const client = new AwsClient({
    retries: 2,
    service: "s3",
    region: "auto",
    accessKeyId: config.accessKeyId,
    secretAccessKey: config.secretAccessKey,
  });

  return {
    getPublicUrl(key: string) {
      return formatPublicUrl(normalizedPublicUrl, key);
    },

    async deleteObjects(keys: string[]) {
      if (keys.length === 0) return;

      await Promise.allSettled(
        keys.map(async (key) => {
          try {
            const response = await client.fetch(
              `https://${config.accountId}.r2.cloudflarestorage.com/${config.bucket}/${encodeR2Key(key)}`,
              { method: "DELETE", signal: AbortSignal.timeout(DELETE_TIMEOUT_MS) },
            );

            if (!response.ok && response.status !== 404) {
              console.error(`[r2] failed to delete ${key}: ${response.status}`);
            }

            await response.body?.cancel();
          } catch (error) {
            const detail = error instanceof Error ? error.message : String(error);
            console.error(`[r2] failed to delete ${key}: ${detail}`);
          }
        }),
      );
    },

    async uploadObject(args: { contentType: string; body: Uint8Array; key: string }) {
      const response = await client.fetch(
        `https://${config.accountId}.r2.cloudflarestorage.com/${config.bucket}/${encodeR2Key(args.key)}`,
        {
          method: "PUT",
          body: new Uint8Array(args.body),
          signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
          headers: {
            "Content-Type": args.contentType,
            "Content-Length": String(args.body.byteLength),
            // Keys include a unique nanoid, so objects are immutable on Cloudflare's CDN.
            "Cache-Control": "public, max-age=31536000, immutable",
          },
        },
      );

      if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(`R2 upload failed (${response.status}): ${detail.slice(0, 200)}`);
      }

      await response.body?.cancel();

      return { key: args.key, url: formatPublicUrl(normalizedPublicUrl, args.key) };
    },

    async promoteObject(args: { expectedFolder: string; userPublicId: string; key: string }) {
      const expectedPrefix = `${TEMP_PREFIX}${args.expectedFolder}/${args.userPublicId}/`;

      if (!args.key.startsWith(expectedPrefix)) {
        return { ok: false as const, code: "invalid_key" as const };
      }

      const filename = args.key.slice(expectedPrefix.length);

      if (!SAFE_FILENAME_RE.test(filename)) {
        return { ok: false as const, code: "invalid_key" as const };
      }

      const ext = filename.slice(filename.lastIndexOf("."));
      // Mint a fresh permanent key per promotion so concurrent/retried rollbacks never delete a committed item's copy.
      const permanentKey = `${args.expectedFolder}/${args.userPublicId}/${nanoid()}${ext}`;

      const copyResponse = await client.fetch(
        `https://${config.accountId}.r2.cloudflarestorage.com/${config.bucket}/${encodeR2Key(permanentKey)}`,
        {
          method: "PUT",
          signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
          headers: {
            "x-amz-metadata-directive": "COPY",
            "x-amz-copy-source": `/${config.bucket}/${encodeR2Key(args.key)}`,
          },
        },
      );

      if (copyResponse.status === 404) {
        await copyResponse.body?.cancel();

        return { ok: false as const, code: "not_found" as const };
      }

      if (!copyResponse.ok) {
        const detail = await copyResponse.text().catch(() => "");
        throw new Error(`R2 promote failed (${copyResponse.status}): ${detail.slice(0, 200)}`);
      }

      // S3/R2 CopyObject can return HTTP 200 with an <Error> XML payload after headers are sent.
      const copyBody = await copyResponse.text();

      if (copyBody.includes("<Error>")) {
        throw new Error(`R2 promote failed (200 XML error): ${copyBody.slice(0, 200)}`);
      }

      // Keep temp/ intact until the caller's DB write commits (callers delete temp/ after commit; 24h lifecycle sweeps leftovers).
      return { key: permanentKey, ok: true as const, url: formatPublicUrl(normalizedPublicUrl, permanentKey) };
    },
  };
}
