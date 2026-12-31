// Server-side file validation (magic-byte sniffing) and image normalization (EXIF strip, resize, WebP) via `sharp`.
import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";

import type { ImagePolicy, FilePolicy } from "../index";

/**
 * Validates raw file bytes against `policy` using magic-byte detection (`file-type`).
 * For image policies, strips EXIF metadata, applies orientation, resizes, and re-encodes as WebP.
 */
export async function processFile(args: { policy: FilePolicy; buffer: Buffer }) {
  const { buffer, policy } = args;

  if (buffer.byteLength === 0) {
    return { ok: false as const, code: "empty_file" as const, message: "The uploaded file is empty." };
  }

  if (buffer.byteLength > policy.maxBytes) {
    return {
      ok: false as const,
      code: "file_too_large" as const,
      message: "The uploaded file exceeds the maximum allowed size.",
    };
  }

  const detected = await fileTypeFromBuffer(buffer);

  if (!detected || !policy.allowedMimeTypes.includes(detected.mime)) {
    return { ok: false as const, code: "unsupported_type" as const, message: "Unsupported file format." };
  }

  if (policy.kind === "image") {
    return processImage({ buffer, policy });
  }

  return {
    buffer,
    ext: detected.ext,
    ok: true as const,
    folder: policy.folder,
    size: buffer.byteLength,
    contentType: detected.mime,
    width: null as number | null,
    height: null as number | null,
  };
}

async function processImage(args: { policy: ImagePolicy; buffer: Buffer }) {
  const { resize } = args.policy;

  try {
    // `.rotate()` applies EXIF orientation before sharp strips all metadata (including GPS).
    const { data, info } = await sharp(args.buffer)
      .rotate()
      .resize({
        fit: resize.fit,
        width: resize.width,
        height: resize.height,
        withoutEnlargement: resize.fit === "inside",
      })
      .webp({ quality: resize.quality })
      .toBuffer({ resolveWithObject: true });

    return {
      ext: "webp",
      buffer: data,
      size: info.size,
      ok: true as const,
      contentType: "image/webp",
      folder: args.policy.folder,
      width: info.width as number | null,
      height: info.height as number | null,
    };
  } catch {
    return {
      ok: false as const,
      code: "invalid_file" as const,
      message: "Could not process the uploaded image.",
    };
  }
}
