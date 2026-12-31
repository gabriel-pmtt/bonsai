// Prebuilt sharp bundles libheif for AVIF only (no HEVC/libde265), so HEIC/HEIF must be converted client-side.
export const IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;

export type ImagePolicy = {
  resize: { fit: "inside" | "cover"; quality: number; height: number; width: number };
  allowedMimeTypes: readonly string[];
  maxBytes: number;
  folder: string;
  kind: "image";
};

export type DocumentPolicy = {
  allowedMimeTypes: readonly string[];
  maxBytes: number;
  kind: "document";
  folder: string;
};

export type FilePolicy = DocumentPolicy | ImagePolicy;

export type ClientFilePolicy = Pick<FilePolicy, "allowedMimeTypes" | "maxBytes">;

export type FileValidationErrorCode = "unsupported_type" | "file_too_large" | "invalid_file" | "empty_file";

export type ClientFileValidationErrorCode = Exclude<FileValidationErrorCode, "invalid_file">;
