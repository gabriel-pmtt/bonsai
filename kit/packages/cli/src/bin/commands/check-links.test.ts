import { writeFileSync, mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import { tmpdir } from "node:os";
import path from "node:path";

import { checkProjectLinks } from "./check-links";

const tempDirs: string[] = [];

function createTempProject() {
  const dir = mkdtempSync(path.join(tmpdir(), "bonsai-check-links-"));
  tempDirs.push(dir);
  return dir;
}

function writeProjectFile(root: string, relPath: string, content: string) {
  const full = path.join(root, relPath);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content, "utf8");
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { force: true, recursive: true });
  }
});

describe("checkProjectLinks", () => {
  it("passes when all relative markdown links resolve and ignores external URLs, anchors, web routes, and code blocks", () => {
    const root = createTempProject();

    writeProjectFile(root, "src/orders/service.ts", "export const ok = true;\n");
    writeProjectFile(root, "docs/features/orders/detail.md", "# Detail\n");
    writeProjectFile(
      root,
      "docs/features/orders/README.md",
      [
        "# Orders",
        "",
        "See [service](../../../src/orders/service.ts#L1-L5) and [detail](detail.md?foo=1#top).",
        "External: [site](https://example.com), [mail](mailto:a@b.com), [anchor](#section), [route](/orders/new).",
        "Inline code ignored: `[ignored inline](./missing-inline.md)` and ``[also ignored](./missing2.md)``.",
        "Image ignored: ![diagram](./missing-image.png)",
        "",
        "```markdown",
        "[ignored inside code block](./does-not-exist.md)",
        "```",
      ].join("\n"),
    );

    const result = checkProjectLinks(root);

    expect(result.checkedFiles).toBe(2);
    expect(result.brokenLinks).toEqual([]);
  });

  it("reports broken relative links with file path and 1-based line numbers", () => {
    const root = createTempProject();

    writeProjectFile(
      root,
      "docs/features/orders/README.md",
      [
        "# Orders",
        "",
        "Broken [handler](../../../src/orders/missing.ts) here.",
        "Also broken [guide](./no-such-file.md#section).",
      ].join("\n"),
    );

    const result = checkProjectLinks(root);

    expect(result.checkedFiles).toBe(1);
    expect(result.brokenLinks).toEqual([
      "docs/features/orders/README.md:3 -> ../../../src/orders/missing.ts",
      "docs/features/orders/README.md:4 -> ./no-such-file.md#section",
    ]);
  });

  it("ignores markdown files inside build and vendor directories", () => {
    const root = createTempProject();

    writeProjectFile(root, "README.md", "# Root\n");
    writeProjectFile(root, "node_modules/pkg/README.md", "[broken](./missing.md)\n");
    writeProjectFile(root, "dist/README.md", "[broken](./missing.md)\n");
    writeProjectFile(root, ".next/README.md", "[broken](./missing.md)\n");

    const result = checkProjectLinks(root);

    expect(result.checkedFiles).toBe(1);
    expect(result.brokenLinks).toEqual([]);
  });
});
