// Internal Cloudflare R2 configuration reader and key/URL formatting helpers.

export function readR2Config() {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.R2_BUCKET?.trim();
  const publicUrl = process.env.R2_PUBLIC_URL?.trim().replace(/\/$/, "");

  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicUrl) {
    return null;
  }

  return { bucket, accountId, publicUrl, accessKeyId, secretAccessKey };
}

export function encodeR2Key(key: string) {
  return key.split("/").map(encodeURIComponent).join("/");
}

export function formatPublicUrl(publicUrl: string, key: string) {
  if (key.startsWith("https://") || key.startsWith("http://")) return key;

  const base = publicUrl.trim().replace(/\/$/, "");

  return base ? `${base}/${key}` : key;
}
