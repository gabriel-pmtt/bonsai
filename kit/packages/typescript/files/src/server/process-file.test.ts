// @vitest-environment node
import { describe, expect, it } from "vitest";
import sharp from "sharp";

import { IMAGE_MIME_TYPES, type FilePolicy } from "../index";
import { processFile } from "./process-file";

const MAX_BYTES = 8 * 1024 * 1024;

const ITEM_POLICY: FilePolicy = {
  kind: "image",
  maxBytes: MAX_BYTES,
  folder: "items/photos",
  allowedMimeTypes: IMAGE_MIME_TYPES,
  resize: { quality: 82, width: 1600, height: 1600, fit: "inside" },
};

const LOGO_POLICY: FilePolicy = {
  kind: "image",
  maxBytes: MAX_BYTES,
  folder: "orgs/logos",
  allowedMimeTypes: IMAGE_MIME_TYPES,
  resize: { width: 512, height: 512, quality: 85, fit: "cover" },
};

const COVER_POLICY: FilePolicy = {
  kind: "image",
  maxBytes: MAX_BYTES,
  folder: "orgs/covers",
  allowedMimeTypes: IMAGE_MIME_TYPES,
  resize: { height: 900, quality: 82, width: 1600, fit: "inside" },
};

const PDF_POLICY: FilePolicy = {
  kind: "document",
  maxBytes: MAX_BYTES,
  folder: "documents/manuals",
  allowedMimeTypes: ["application/pdf"],
};

async function makePng(width: number, height: number) {
  return sharp({
    create: { width, height, channels: 3, background: { b: 40, g: 80, r: 220 } },
  })
    .png()
    .toBuffer();
}

describe("processFile", () => {
  it("converts a valid image to WebP and shrinks oversized photos inside 1600x1600", async () => {
    const input = await makePng(2400, 1200);
    const res = await processFile({ buffer: input, policy: ITEM_POLICY });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.contentType).toBe("image/webp");
    expect(res.ext).toBe("webp");
    expect(res.folder).toBe("items/photos");
    expect(res.width).toBe(1600);
    expect(res.height).toBe(800);
  });

  it("does not enlarge small images when fit is inside", async () => {
    const input = await makePng(400, 300);
    const res = await processFile({ buffer: input, policy: ITEM_POLICY });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.width).toBe(400);
    expect(res.height).toBe(300);
  });

  it("crops cover-fit policies into a 512x512 square WebP", async () => {
    const input = await makePng(1000, 600);
    const res = await processFile({ buffer: input, policy: LOGO_POLICY });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.folder).toBe("orgs/logos");
    expect(res.width).toBe(512);
    expect(res.height).toBe(512);
  });

  it("fits wide images inside 1600x900 WebP for cover policies", async () => {
    const input = await makePng(2000, 1500);
    const res = await processFile({ buffer: input, policy: COVER_POLICY });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.folder).toBe("orgs/covers");
    expect(res.width).toBe(1200);
    expect(res.height).toBe(900);
  });

  it("strips EXIF metadata from uploaded photos", async () => {
    const jpegWithExif = await sharp({
      create: { width: 200, channels: 3, height: 200, background: { r: 20, b: 200, g: 120 } },
    })
      .jpeg()
      .withExif({ IFD0: { Make: "TestCamera", ImageDescription: "Secret GPS" } })
      .toBuffer();

    const beforeMeta = await sharp(jpegWithExif).metadata();
    expect(beforeMeta.exif).toBeDefined();

    const res = await processFile({ policy: ITEM_POLICY, buffer: jpegWithExif });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const afterMeta = await sharp(res.buffer).metadata();
    expect(afterMeta.format).toBe("webp");
    expect(afterMeta.exif).toBeUndefined();
  });

  it("passes verified PDF bytes through for document policies", async () => {
    const pdfBytes = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n", "utf8");
    const res = await processFile({ buffer: pdfBytes, policy: PDF_POLICY });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.contentType).toBe("application/pdf");
    expect(res.ext).toBe("pdf");
    expect(res.folder).toBe("documents/manuals");
    expect(res.width).toBeNull();
    expect(res.height).toBeNull();
  });

  it("rejects spoofed non-image bytes (PDF) for image policies", async () => {
    const fakePdf = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\n", "utf8");
    const res = await processFile({ buffer: fakePdf, policy: ITEM_POLICY });

    expect(res).toMatchObject({ ok: false, code: "unsupported_type" });
  });

  it("rejects corrupt bytes that fake a JPEG header", async () => {
    const corruptJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
    const res = await processFile({ buffer: corruptJpeg, policy: ITEM_POLICY });

    expect(res).toMatchObject({ ok: false, code: "invalid_file" });
  });

  it("rejects empty and oversized files", async () => {
    const emptyRes = await processFile({ policy: ITEM_POLICY, buffer: Buffer.alloc(0) });
    expect(emptyRes).toMatchObject({ ok: false, code: "empty_file" });

    const oversized = Buffer.alloc(MAX_BYTES + 1);
    const bigRes = await processFile({ buffer: oversized, policy: ITEM_POLICY });
    expect(bigRes).toMatchObject({ ok: false, code: "file_too_large" });
  });
});
