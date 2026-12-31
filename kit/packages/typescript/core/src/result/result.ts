// Discriminated union result (`{ ok: true, data }` | `{ ok: false, error }`) and constructors (`result.ok`, `result.err`).

export type ResultFields<T extends Record<string, unknown> = Record<string, unknown>> = Partial<
  Record<keyof T & string, string>
>;

export type ResultMeta = { description?: string; message?: string;
};

export type ResultErrOptions = { fields?: Record<string, string>; } & ResultMeta; 

export type ResultOk<S> = { ok: true; data: S; } & ResultMeta; 

export type ResultErr<E = string> = {
  fields?: Record<string, string>;
  ok: false;
  error: E;
} & ResultMeta;

export type Result<S, E = string> = ResultErr<E> | ResultOk<S>;

export const result = { ok, err };

/** Type guard for failed results (`{ ok: false, error }`), useful in transport/observability middleware. */
export function isResultErr(value: unknown): value is ResultErr<unknown> {
  return typeof value === "object" && value !== null && "ok" in value && value.ok === false && "error" in value;
}

/** Type guard for successful results (`{ ok: true, data }`). */
export function isResultOk(value: unknown): value is ResultOk<unknown> {
  return typeof value === "object" && value !== null && "ok" in value && value.ok === true && "data" in value;
}

/** Success result (`result.ok(data)` or `result.ok(data, { message: "Saved" })`). */
function ok<S>(data: S, options?: ResultMeta) {
  return {
    data,
    ok: true as const,
    ...(options?.message !== undefined && { message: options.message }),
    ...(options?.description !== undefined && { description: options.description }),
  } as ResultOk<S>;
}

/** Error result (`result.err("not_found")` or `result.err("conflict", { message: "…", fields: { … } })`). Preserves literal `E` via `<const E>`. */
function err<const E>(error: E, options?: ResultErrOptions) {
  return {
    error,
    ok: false as const,
    ...(options?.fields !== undefined && { fields: options.fields }),
    ...(options?.message !== undefined && { message: options.message }),
    ...(options?.description !== undefined && { description: options.description }),
  } as ResultErr<E>;
}
