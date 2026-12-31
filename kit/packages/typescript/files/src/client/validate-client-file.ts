// Client-side pre-upload file validation against a shared `ClientFilePolicy`.
import type { ClientFilePolicy } from "../index";

/** Accepts both browser `File` objects (`size`, `type`) and Expo/React Native picker assets (`size`/`fileSize`, `mimeType`). */
export type ClientFileInput = {
  fileSize?: number | null;
  mimeType?: string | null;
  size?: number | null;
  type?: string | null;
};

/**
 * UX-only pre-upload check (never a security boundary — always validate real bytes on the server with `processFile`).
 */
export function validateClientFile(args: { policy: ClientFilePolicy; file: ClientFileInput; }) {
  const { file, policy } = args;
  const size = file.size ?? file.fileSize;

  if (size != null && size === 0) {
    return { ok: false as const, code: "empty_file" as const, message: "The selected file is empty." };
  }

  if (size != null && size > policy.maxBytes) {
    return {
      ok: false as const,
      code: "file_too_large" as const,
      message: "The selected file exceeds the maximum allowed size.",
    };
  }

  const mime = (file.mimeType ?? file.type ?? "").trim().toLowerCase();

  if (!mime || !policy.allowedMimeTypes.includes(mime)) {
    return { ok: false as const, code: "unsupported_type" as const, message: "Unsupported file format." };
  }

  return { ok: true as const };
}
