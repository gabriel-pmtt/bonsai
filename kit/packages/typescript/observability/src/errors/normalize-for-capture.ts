// [server (safe on client)] Normalizes Drizzle/Postgres errors into clean, groupable Errors + structured pgMeta (never including Drizzle params).
import { collapseWhitespace, collectCauseChain, extractDbFields, truncateLine, firstLine } from "./_private/error-chain";
import { normalizeError } from "./normalize-error";

const MAX_CAUSE_DEPTH = 6;
const MAX_SQL_CAPTURE_LENGTH = 500;

export type PgErrorMeta = {
  pgConstraint?: string;
  pgColumn?: string;
  pgTable?: string;
  pgCode?: string;
  pgHint?: string;
  sql?: string;
};

export type NormalizedCaptureError = {
  pgMeta?: PgErrorMeta;
  error: Error;
};

/**
 * Walks `error.cause` up to depth 6 for Postgres/Drizzle fields (`code`, `query`, `hint`, `constraint`, `table`, `column`).
 * - DB errors return a clean `PostgresError` / `DatabaseQueryError` with original stack frames preserved and structured `pgMeta` (no `params`).
 * - Postgres `detail` is omitted because it embeds row values (e.g. `Key (email)=(user@example.com) already exists.`).
 * - Non-DB errors pass through untouched.
 */
export function normalizeErrorForCapture(error: unknown): NormalizedCaptureError {
  const root = normalizeError(error);
  const chain = collectCauseChain(root, MAX_CAUSE_DEPTH);
  const db = extractDbFields(chain);

  if (!db.code && !db.query) {
    return { error: root };
  }

  const pgMeta: PgErrorMeta = {
    ...(db.code ? { pgCode: db.code } : {}),
    ...(db.hint ? { pgHint: db.hint } : {}),
    ...(db.constraint ? { pgConstraint: db.constraint } : {}),
    ...(db.table ? { pgTable: db.table } : {}),
    ...(db.column ? { pgColumn: db.column } : {}),
    ...(db.query ? { sql: truncateLine(collapseWhitespace(db.query), MAX_SQL_CAPTURE_LENGTH) } : {}),
  };

  const rootMessage = pickRootMessage(chain, root);
  const cleanError = new Error(db.code ? `PG ${db.code}: ${rootMessage}` : rootMessage);

  cleanError.name = db.code ? "PostgresError" : "DatabaseQueryError";

  const frames = extractStackFrames(chain);

  if (frames) {
    cleanError.stack = `${cleanError.name}: ${cleanError.message}${frames}`;
  }

  return { pgMeta, error: cleanError };
}

function pickRootMessage(chain: unknown[], fallback: Error) {
  for (let index = chain.length - 1; index >= 0; index -= 1) {
    const item = chain[index];

    if (item instanceof Error && item.message.trim().length > 0) {
      return sanitizeDbMessage(item.message);
    }
  }

  return sanitizeDbMessage(fallback.message);
}

function sanitizeDbMessage(message: string) {
  const withoutParams = message.split(/\r?\nparams:/i)[0] ?? message;

  return firstLine(withoutParams);
}

function extractStackFrames(chain: unknown[]) {
  for (const item of chain) {
    if (!(item instanceof Error) || !item.stack) continue;

    const frameStart = item.stack.indexOf("\n    at ");

    if (frameStart !== -1) {
      return item.stack.slice(frameStart);
    }
  }

  return undefined;
}
