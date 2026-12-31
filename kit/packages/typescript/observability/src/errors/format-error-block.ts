// [server + client] Formats caught errors into a concise dev terminal/console block and provides a non-production console helper.
import {
  collapseWhitespace,
  collectCauseChain,
  extractDbFields,
  truncateLine,
  readString,
  firstLine,
} from "./_private/error-chain";
import { normalizeError } from "./normalize-error";

declare const __DEV__: undefined | boolean;

const MAX_CAUSE_DEPTH = 6;
const MAX_SQL_PREVIEW_LENGTH = 180;
const MAX_MESSAGE_LENGTH = 200;
const MAX_PROJECT_FRAMES = 2;

export type ErrorBlockContext = {
  requestId?: string;
  service?: string;
  reason?: string;
  path?: string;
};

export type DevClientErrorContext = {
  enabled?: boolean;
} & ErrorBlockContext;

/** Formats an error and its nested `cause` chain (PG code/message/detail/hint, SQL <= 180 chars, and up to 2 project stack frames). */
export function formatErrorBlock(error: unknown, context?: ErrorBlockContext) {
  const root = normalizeError(error);
  const chain = collectCauseChain(root, MAX_CAUSE_DEPTH);
  const lines: string[] = [];

  lines.push(formatHeader(context));
  lines.push(`  ${root.name}: ${truncateLine(firstLine(root.message), MAX_MESSAGE_LENGTH)}`);

  for (const cause of chain.slice(1)) {
    const code = readString(cause, "code");
    const codeTag = code ? ` (${code})` : "";
    const label = cause instanceof Error ? `${cause.name}${codeTag}: ${firstLine(cause.message)}` : String(cause);

    lines.push(`  cause: ${truncateLine(label, MAX_MESSAGE_LENGTH)}`);
  }

  const db = extractDbFields(chain);
  const rootCode = readString(root, "code");

  if (rootCode && chain.length === 1) lines.push(`  code: ${rootCode}`);
  if (db.detail) lines.push(`  detail: ${truncateLine(firstLine(db.detail), MAX_MESSAGE_LENGTH)}`);
  if (db.hint) lines.push(`  hint: ${truncateLine(firstLine(db.hint), MAX_MESSAGE_LENGTH)}`);
  if (db.query) lines.push(`  sql: ${truncateLine(collapseWhitespace(db.query), MAX_SQL_PREVIEW_LENGTH)}`);

  for (const frame of extractProjectFrames(chain)) {
    lines.push(`  ${frame}`);
  }

  return lines.join("\n");
}

/** Prints a formatted error block to `console.error` in non-production environments (safe in browser, RN, and Node). */
export function logDevClientError(error: unknown, context?: DevClientErrorContext) {
  if (context?.enabled === false) return;
  if (context?.enabled !== true && !isDevEnvironment()) return;

  console.error(formatErrorBlock(error, context));
}

function isDevEnvironment() {
  if (typeof __DEV__ === "boolean") {
    return __DEV__;
  }

  // Non-optional `process.env.NODE_ENV` lets bundlers statically inline it even when `process` is absent in browsers.
  try {
    const nodeEnv = process.env.NODE_ENV;

    if (typeof nodeEnv === "string") {
      return nodeEnv !== "production";
    }
  } catch {
    return false;
  }

  return typeof process !== "undefined";
}

function formatHeader(context?: ErrorBlockContext) {
  const tag = `[${context?.service ?? "api"}:error]`;
  const path = context?.path ? ` ${context.path}` : "";
  const meta: string[] = [];

  if (context?.reason) meta.push(`reason=${context.reason}`);
  if (context?.requestId) meta.push(`requestId=${context.requestId}`);

  return `${tag}${path}${meta.length > 0 ? ` (${meta.join(", ")})` : ""}`;
}

function extractProjectFrames(chain: unknown[]) {
  const frames: string[] = [];

  for (const item of chain) {
    if (!(item instanceof Error) || !item.stack) continue;

    for (const rawLine of item.stack.split("\n")) {
      const line = rawLine.trim();

      if (!line.startsWith("at ")) continue;
      if (isInternalFrame(line)) continue;
      if (frames.includes(line)) continue;

      frames.push(line);

      if (frames.length >= MAX_PROJECT_FRAMES) return frames;
    }
  }

  return frames;
}

function isInternalFrame(line: string) {
  return (
    line.includes("node_modules") ||
    line.includes("node:internal") ||
    line.includes("(node:") ||
    line.includes("(internal/")
  );
}
