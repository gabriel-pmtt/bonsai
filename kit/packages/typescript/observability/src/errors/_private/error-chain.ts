// [server + client] Internal helpers for walking nested error `cause` chains and extracting Postgres / Drizzle fields.

const DEFAULT_MAX_CAUSE_DEPTH = 6;
// PostgreSQL SQLSTATE codes are 5 chars: 2-char class (00-58/72/0A-3F, F0, HV, P0, XX) + 3-char alphanumeric condition.
const PG_SQLSTATE_RE = /^(?:[0-9][0-9A-Z]|F0|HV|P0|XX)[0-9A-Z]{3}$/;

export type ExtractedDbFields = {
  constraint?: string;
  column?: string;
  detail?: string;
  query?: string;
  table?: string;
  code?: string;
  hint?: string;
};

/** Walks `error.cause` up to `maxDepth` hops (cycle-safe), returning `[root, ...causes]`. */
export function collectCauseChain(root: Error, maxDepth = DEFAULT_MAX_CAUSE_DEPTH) {
  const chain: unknown[] = [root];
  const seen = new WeakSet<object>([root]);
  let current: unknown = root;

  for (let depth = 0; depth < maxDepth; depth += 1) {
    if (!isRecord(current) || current.cause === undefined || current.cause === null) break;

    const next = current.cause;

    if (typeof next === "object") {
      if (seen.has(next)) break;
      seen.add(next);
    }

    chain.push(next);
    current = next;
  }

  return chain;
}

/** Extracts Postgres/Drizzle metadata across a cause chain, preferring the deepest PG driver fields and outer SQL query (never reading `params`). */
export function extractDbFields(chain: unknown[]): ExtractedDbFields {
  let code: undefined | string;
  let detail: undefined | string;
  let hint: undefined | string;
  let constraint: undefined | string;
  let table: undefined | string;
  let column: undefined | string;
  let query: undefined | string;

  for (const item of chain) {
    if (!query) query = readString(item, "query") ?? readString(item, "sql");
  }

  for (let index = chain.length - 1; index >= 0; index -= 1) {
    const item = chain[index];

    if (!code) {
      const candidate = readString(item, "code");

      if (candidate && PG_SQLSTATE_RE.test(candidate)) code = candidate;
    }
    if (!detail) detail = readString(item, "detail");
    if (!hint) hint = readString(item, "hint");
    if (!constraint) constraint = readString(item, "constraint");
    if (!table) table = readString(item, "table");
    if (!column) column = readString(item, "column");
  }

  return { code, hint, query, table, column, detail, constraint };
}

export function readString(item: unknown, key: string) {
  if (!isRecord(item)) return undefined;

  const value = item[key];

  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

export function firstLine(text: string) {
  const index = text.indexOf("\n");

  return (index === -1 ? text : text.slice(0, index)).trim();
}

export function collapseWhitespace(text: string) {
  return text.replace(/\s+/g, " ").trim();
}

export function truncateLine(text: string, maxLength: number) {
  if (text.length <= maxLength) return text;

  return `${text.slice(0, maxLength - 1)}…`;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
