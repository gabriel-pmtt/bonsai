# File & Image Validation (`@bonsai-dev/files`)

Storage-agnostic rules for validating and processing user-uploaded files safely on the server, plus lightweight UX validation on the client. Pair with your object-storage doc (e.g. Cloudflare R2) for persistence.

## Why naive presigned URLs are unsafe

A presigned `PUT` URL only enforces what the client *claims* in HTTP headers (`Content-Type`, `Content-Length`). Because bytes go straight to object storage, the server never inspects them — a client can upload HTML, scripts, or arbitrary binaries disguised as `image/jpeg`.

**Default approach:** proxy images and small-to-medium files (up to ~10 MB) through an authenticated server endpoint (`POST /api/uploads`) on a persistent server (no 4.5 MB serverless body cap). For large files (e.g. videos / 100 MB+ archives), switch to presigned `PUT` into a private `temp/` quarantine with a 24h lifecycle rule and server/Worker verification before publishing.

## Server validation pipeline (`@bonsai-dev/files/server`)

1. **Authenticate & rate-limit:** require a session and apply rate limiting (e.g. via your Redis/rate-limiter doc).
2. **Cap the raw request stream:** reject oversized `Content-Length` headers early **and** cap the body stream (`TransformStream` byte counter) before `formData()` buffers chunked requests.
3. **Define per-purpose policies (`upload-policies.ts`):** map each Zod-validated `purpose` (`FilePolicy` from `@bonsai-dev/files`) to its `kind` (`"image" | "document"`), `maxBytes`, `allowedMimeTypes`, target `folder`, and resize dimensions.
4. **Validate real bytes with `processFile` (`@bonsai-dev/files/server`):** never trust filename extensions or `Content-Type` headers — `processFile` checks magic bytes, verifies documents against `allowedMimeTypes`, and re-encodes images to WebP (capped dimensions, EXIF/GPS stripped). Map its error `code` (`empty_file`, `file_too_large`, `unsupported_type`, `invalid_file`) to copy in the project's UI language and respond `413` for `file_too_large` / `400` for the rest.
5. **Persist clean bytes:** hand the processed buffer to your storage adapter (e.g. your Cloudflare R2 client).

## Client UX validation (`@bonsai-dev/files/client`)

Client checks are **UX only** (fast feedback before sending bytes over the wire) — never a security boundary.

- Use `validateClientFile` from `@bonsai-dev/files/client` (zero Node dependencies; accepts both browser `File` and Expo picker assets) with the same `maxBytes` / `allowedMimeTypes` policy and error codes (`empty_file`, `file_too_large`, `unsupported_type`).
- **HEIC/HEIF images:** prebuilt `sharp` bundles `libheif` for AVIF only (no HEVC), so convert HEIC/HEIF photos to JPEG client-side before uploading.
