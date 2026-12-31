// [server + client] Redacts sensitive keys and truncates deep objects before sending structured attributes to loggers.
export type LogAttributeValue =
  | { [key: string]: LogAttributeValue }
  | LogAttributeValue[]
  | boolean
  | number
  | string
  | null;

export type LogProps = Record<string, unknown>;

const SENSITIVE_KEY_PATTERN =
  /password|passwd|token|cookie|authorization|bearer|secret|api[_-]?key|private[_-]?key|jwt|session|credit[_-]?card|card[_-]?number|cvv|ssn|tax[_-]?id|cpf/i;
const MAX_SCRUB_DEPTH = 4;

/** Recursively redacts sensitive keys (`password`, `token`, `secret`, etc.), breaks cycles, and truncates values deeper than 4 levels. */
export function scrubLogProps(props?: LogProps) {
  if (!props) return {};

  return scrubObject(props, 0, new WeakSet<object>());
}

function scrubObject(value: Record<string, unknown>, depth: number, seen: WeakSet<object>) {
  seen.add(value);
  const out: Record<string, LogAttributeValue> = {};

  for (const [key, item] of Object.entries(value)) {
    if (item === undefined) continue;

    if (SENSITIVE_KEY_PATTERN.test(key)) {
      out[key] = "[REDACTED]";
      continue;
    }

    out[key] = scrubValue(item, depth + 1, seen);
  }

  seen.delete(value);

  return out;
}

function scrubValue(value: unknown, depth: number, seen: WeakSet<object>): LogAttributeValue {
  if (value === null || typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }

  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "[INVALID_DATE]" : value.toISOString();

  if (typeof value !== "object") return String(value);

  if (seen.has(value)) return "[CIRCULAR]";

  if (depth >= MAX_SCRUB_DEPTH) return "[TRUNCATED]";

  if (value instanceof Error) {
    return {
      ...scrubObject(value as unknown as Record<string, unknown>, depth, seen),
      name: value.name,
      message: value.message,
    };
  }

  if (Array.isArray(value)) {
    seen.add(value);
    const items: LogAttributeValue[] = value
      .filter((entry) => entry !== undefined)
      .map((entry) => scrubValue(entry, depth + 1, seen));
    seen.delete(value);

    return items;
  }

  return scrubObject(value as Record<string, unknown>, depth, seen);
}
