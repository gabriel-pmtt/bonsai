import { writeFileSync, readFileSync, mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import path from "node:path";

import { collectInstalledPackages, type ComposeContext, evaluateCondition, composeMarkdown } from "./doc-composer";

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "..",
  "..",
  "..",
  "..",
  "..",
  "..",
  "..",
);
const TS_REDIS_DOC = path.join(REPO_ROOT, "kit", "docs", "typescript", "redis", "redis.md");
const OBSERVABILITY_DOC = path.join(REPO_ROOT, "kit", "docs", "typescript", "observability", "observability.md");

describe("evaluateCondition", () => {
  const ctx: ComposeContext = {
    docPaths: ["typescript/drizzle", "database/redis"],
    installedPackages: new Set(["@bonsai-dev/redis", "drizzle-orm"]),
  };

  it("matches doc paths (exact, prefixed, parent, or child) and packages", () => {
    expect(evaluateCondition("docs/typescript/drizzle", ctx)).toBe(true);
    expect(evaluateCondition("typescript/drizzle/drizzle.md", ctx)).toBe(true);
    expect(evaluateCondition("docs/database", ctx)).toBe(true);
    expect(evaluateCondition("docs/typescript/expo", ctx)).toBe(false);
    expect(evaluateCondition("pkg:@bonsai-dev/redis", ctx)).toBe(true);
    expect(evaluateCondition("pkg:@bonsai-dev/r2", ctx)).toBe(false);
  });

  it("supports &&, ||, and !", () => {
    expect(evaluateCondition("docs/typescript/drizzle && pkg:@bonsai-dev/redis", ctx)).toBe(true);
    expect(evaluateCondition("docs/typescript/drizzle && pkg:@bonsai-dev/r2", ctx)).toBe(false);
    expect(evaluateCondition("docs/typescript/expo || pkg:@bonsai-dev/redis", ctx)).toBe(true);
    expect(evaluateCondition("!pkg:@bonsai-dev/r2", ctx)).toBe(true);
  });
});

describe("composeMarkdown", () => {
  it("composes docs/typescript/redis/redis.md and docs/typescript/observability/observability.md based on active docs and packages", () => {
    const rawRedis = readFileSync(TS_REDIS_DOC, "utf8");

    const plainRedis = composeMarkdown(TS_REDIS_DOC, rawRedis, {
      installedPackages: new Set(),
      docPaths: ["typescript/redis"],
    });
    expect(plainRedis).toContain("## Kit helpers (`@bonsai-dev/redis`)");
    expect(plainRedis).not.toContain("## Drizzle query cache");
    expect(plainRedis).not.toContain("@include");

    const withDrizzle = composeMarkdown(TS_REDIS_DOC, rawRedis, {
      installedPackages: new Set(["@bonsai-dev/redis"]),
      docPaths: ["typescript/redis", "typescript/drizzle"],
    });
    expect(withDrizzle).toContain("## Kit helpers (`@bonsai-dev/redis`)");
    expect(withDrizzle).toContain("## Drizzle query cache (`upstashCache`)");

    const rawObs = readFileSync(OBSERVABILITY_DOC, "utf8");

    const obsNodeOnly = composeMarkdown(OBSERVABILITY_DOC, rawObs, {
      installedPackages: new Set(["@bonsai-dev/posthog"]),
      docPaths: ["typescript/observability", "typescript/node"],
    });
    expect(obsNodeOnly).toContain("## PostHog — Node (`@bonsai-dev/posthog`)");
    expect(obsNodeOnly).not.toContain("## PostHog — Expo");

    const obsBoth = composeMarkdown(OBSERVABILITY_DOC, rawObs, {
      installedPackages: new Set(["@bonsai-dev/posthog"]),
      docPaths: ["typescript/observability", "typescript/node", "typescript/expo"],
    });
    expect(obsBoth).toContain("## PostHog — Node (`@bonsai-dev/posthog`)");
    expect(obsBoth).toContain("## PostHog — Expo (`@bonsai-dev/posthog/expo`)");
  });

  it("throws on missing or circular includes", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "bonsai-compose-"));
    try {
      const a = path.join(dir, "a.md");
      const b = path.join(dir, "b.md");
      writeFileSync(a, "<!-- @include ./missing.md -->\n");
      expect(() => composeMarkdown(a, readFileSync(a, "utf8"), { docPaths: [], installedPackages: new Set() })).toThrow(
        /Missing @include target/,
      );

      writeFileSync(a, "<!-- @include ./b.md -->\n");
      writeFileSync(b, "<!-- @include ./a.md -->\n");
      expect(() => composeMarkdown(a, readFileSync(a, "utf8"), { docPaths: [], installedPackages: new Set() })).toThrow(
        /Circular @include/,
      );
    } finally {
      rmSync(dir, { force: true, recursive: true });
    }
  });
  it("never produces double-CR (\\r\\r\\n) when composing CRLF docs and blocks", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "bonsai-compose-crlf-"));
    try {
      const mainDoc = path.join(dir, "main.md");
      const block = path.join(dir, "block.md");
      writeFileSync(block, "## Block\r\n\r\nLine 1\r\nLine 2\r\n");
      const raw = "# Title\r\n\r\n<!-- @include ./block.md -->\r\n";
      writeFileSync(mainDoc, raw);

      const composed = composeMarkdown(mainDoc, raw, { docPaths: [], installedPackages: new Set() });
      expect(composed).not.toContain("\r\r\n");
      expect(composed).toContain("## Block\r\n\r\nLine 1\r\nLine 2\r\n");
    } finally {
      rmSync(dir, { force: true, recursive: true });
    }
  });
});

describe("collectInstalledPackages", () => {
  it("collects dependencies from root and workspace package.json files", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "bonsai-pkgs-"));
    try {
      mkdirSync(path.join(dir, "apps", "web"), { recursive: true });
      writeFileSync(path.join(dir, "package.json"), JSON.stringify({ devDependencies: { typescript: "^5.0.0" } }));
      writeFileSync(
        path.join(dir, "apps", "web", "package.json"),
        JSON.stringify({ dependencies: { "@bonsai-dev/redis": "^0.1.0" } }),
      );

      const pkgs = collectInstalledPackages(dir);
      expect(pkgs.has("typescript")).toBe(true);
      expect(pkgs.has("@bonsai-dev/redis")).toBe(true);
    } finally {
      rmSync(dir, { force: true, recursive: true });
    }
  });

  it("returns an empty set for non-Node projects without package.json", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "bonsai-dotnet-"));
    try {
      expect(collectInstalledPackages(dir).size).toBe(0);
    } finally {
      rmSync(dir, { force: true, recursive: true });
    }
  });
});
