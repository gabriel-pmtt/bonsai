// What a failed API call throws, so React Query's `error` holds it. `reason` is the API's slug
// (`query.error?.reason === "not_found"`); a mutation that never reached an answer has `"offline"`.
export class ResultError<E = unknown> extends Error {
  readonly fields?: Record<string, string>;
  readonly description?: string;
  readonly reason: E;

  constructor(
    reason: E,
    options?: { fields?: Record<string, string>; description?: string; message?: string },
  ) {
    super(options?.message ?? (typeof reason === "string" ? reason : "result_error"));
    this.name = "ResultError";
    this.reason = reason;
    this.fields = options?.fields;
    this.description = options?.description;
  }
}

export type AnyResult = { error: unknown; ok: false; } | { data: unknown; ok: true; };

/** Success payload of a `Result`: `SuccessOf<Awaited<ReturnType<typeof getOrder>>>`. */
export type SuccessOf<R> = R extends { data: infer S; ok: true; } ? S : never;

/** Error code union of a `Result`: `ErrorOf<Awaited<ReturnType<typeof getOrder>>>`. */
export type ErrorOf<R> = R extends { error: infer E; ok: false; } ? E : never;
