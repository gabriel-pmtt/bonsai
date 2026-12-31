import { afterEach, describe, expect, it, vi } from "vitest";

import { logDevClientError, formatErrorBlock } from "./format-error-block";
import { normalizeErrorForCapture } from "./normalize-for-capture";
import { normalizeError } from "./normalize-error";

describe("normalizeErrorForCapture", () => {
  it("passes non-DB errors through untouched without pgMeta", () => {
    const original = new TypeError("Cannot read properties of undefined");

    const normalized = normalizeErrorForCapture(original);

    expect(normalized.error).toBe(original);
    expect(normalized.pgMeta).toBeUndefined();
  });

  it("does not misclassify Node, network, or tRPC errors carrying non-SQLSTATE .code values as PostgresError", () => {
    const fsError = Object.assign(new Error("no such file or directory"), { code: "ENOENT" });
    const fetchError = Object.assign(new TypeError("fetch failed"), {
      cause: Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" }),
    });
    const trpcError = Object.assign(new Error("Unexpected server error"), {
      name: "TRPCError",
      code: "INTERNAL_SERVER_ERROR",
    });

    for (const err of [fsError, fetchError, trpcError]) {
      const normalized = normalizeErrorForCapture(err);

      expect(normalized.error).toBe(err);
      expect(normalized.pgMeta).toBeUndefined();
    }

    const trpcWrappingDrizzle = Object.assign(new Error("Internal error"), {
      name: "TRPCError",
      code: "INTERNAL_SERVER_ERROR",
      cause: Object.assign(new Error("Failed query: select 1"), { query: "select 1" }),
    });
    const wrapped = normalizeErrorForCapture(trpcWrappingDrizzle);

    expect(wrapped.error.name).toBe("DatabaseQueryError");
    expect(wrapped.pgMeta?.pgCode).toBeUndefined();
    expect(wrapped.pgMeta?.sql).toBe("select 1");
  });

  it("extracts Postgres/Drizzle metadata across nested causes, strips Drizzle params and row values, and preserves stack frames", () => {
    const pgError = Object.assign(new Error('duplicate key value violates unique constraint "user_email_unique"'), {
      code: "23505",
      table: "user",
      column: "email",
      name: "DatabaseError",
      constraint: "user_email_unique",
      hint: "Use ON CONFLICT to handle duplicates.",
      detail: "Key (email)=(user@example.com) already exists.",
    });
    const drizzleError = Object.assign(
      new Error('Failed query: insert into "users"."user" ("email") values ($1)\nparams: ["secret@example.com"]'),
      {
        cause: pgError,
        name: "DrizzleQueryError",
        params: ["secret@example.com"],
        query: 'insert   into\n  "users"."user" ("email")\nvalues ($1)',
      },
    );
    drizzleError.stack = [
      'DrizzleQueryError: Failed query: insert into "users"."user"',
      'params: ["secret@example.com"]',
      "    at executeQuery (node_modules/drizzle-orm/pg-core/session.js:44:12)",
      "    at createUser (src/domains/users/create-user.ts:29:11)",
    ].join("\n");

    const wrapper = Object.assign(new Error("Repository write failed"), { cause: drizzleError });
    wrapper.stack = [
      "Error: Repository write failed",
      "    at createUser (src/domains/users/create-user.ts:29:11)",
      "    at registerUser (src/use-cases/users/register-user.ts:14:9)",
    ].join("\n");

    const { error, pgMeta } = normalizeErrorForCapture(wrapper);

    expect(error.name).toBe("PostgresError");
    expect(error.message).toBe('PG 23505: duplicate key value violates unique constraint "user_email_unique"');
    expect(error.stack).toContain('PostgresError: PG 23505: duplicate key value violates unique constraint "user_email_unique"');
    expect(error.stack).toContain("    at createUser (src/domains/users/create-user.ts:29:11)");
    expect(error.stack).toContain("    at registerUser (src/use-cases/users/register-user.ts:14:9)");
    expect(error.stack).not.toContain("secret@example.com");

    expect(pgMeta).toEqual({
      pgCode: "23505",
      pgTable: "user",
      pgColumn: "email",
      pgConstraint: "user_email_unique",
      pgHint: "Use ON CONFLICT to handle duplicates.",
      sql: 'insert into "users"."user" ("email") values ($1)',
    });
    expect(JSON.stringify(pgMeta)).not.toContain("secret@example.com");
    expect(JSON.stringify(pgMeta)).not.toContain("user@example.com");
  });

  it("uses DatabaseQueryError when only query is present and caps sql at 500 chars", () => {
    const longSql = `select ${"col_a, ".repeat(120)}id from "orders"."order"`;
    const queryError = Object.assign(new Error(`Failed query: ${longSql}\nparams: [42]`), {
      params: [42],
      query: longSql,
    });

    const { error, pgMeta } = normalizeErrorForCapture(queryError);

    expect(error.name).toBe("DatabaseQueryError");
    expect(error.message).not.toContain("params:");
    expect(pgMeta?.pgCode).toBeUndefined();
    expect(pgMeta?.sql?.length).toBeLessThanOrEqual(500);
    expect(pgMeta?.sql?.endsWith("…")).toBe(true);
  });

  it("stops walking cause chains beyond depth 6 and handles cycles safely", () => {
    const deepPg = Object.assign(new Error("too deep"), { code: "42703" });
    let current: Error = deepPg;

    for (let index = 0; index < 7; index += 1) {
      current = Object.assign(new Error(`layer ${index}`), { cause: current });
    }

    const tooDeep = normalizeErrorForCapture(current);

    expect(tooDeep.error).toBe(current);
    expect(tooDeep.pgMeta).toBeUndefined();

    const a = new Error("cycle a") as { cause?: unknown } & Error;
    const b = new Error("cycle b") as { cause?: unknown } & Error;
    a.cause = b;
    b.cause = a;

    expect(normalizeErrorForCapture(a).error).toBe(a);
  });
});

describe("formatErrorBlock and logDevClientError", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("formats unwrapped cause, PG code/detail/hint, SQL <= 180 chars, and up to 2 project frames", () => {
    const longSql = `select ${"column_name, ".repeat(30)}id from "orders"."order" where "user_id" = $1`;
    const pgError = Object.assign(new Error('column "missing_col" does not exist'), {
      code: "42703",
      name: "PostgresError",
      detail: "Key (email)=(user@example.com) already exists.",
      hint: 'Perhaps you meant to reference the column "orders.status".',
    });
    const drizzleError = Object.assign(new Error("Failed query: select *\nfrom orders\nparams: [1]"), {
      cause: pgError,
      query: longSql,
      name: "DrizzleQueryError",
    });
    drizzleError.stack = [
      "DrizzleQueryError: Failed query",
      "    at executeQuery (node_modules/drizzle-orm/pg-core/session.js:44:12)",
      "    at processTicksAndRejections (node:internal/process/task_queues:95:5)",
      "    at findOrders (src/domains/orders/find-orders.ts:42:15)",
      "    at listOrders (src/use-cases/orders/list-orders.ts:18:20)",
      "    at thirdProjectFrame (src/routers/orders.ts:10:5)",
    ].join("\n");

    const output = formatErrorBlock(drizzleError, {
      service: "api",
      path: "orders.list",
      reason: "db_failed",
      requestId: "req_123",
    });

    expect(output).toContain("[api:error] orders.list (reason=db_failed, requestId=req_123)");
    expect(output).toContain('cause: PostgresError (42703): column "missing_col" does not exist');
    expect(output).toContain("detail: Key (email)=(user@example.com) already exists.");
    expect(output).toContain('hint: Perhaps you meant to reference the column "orders.status".');
    expect(output).toContain("at findOrders (src/domains/orders/find-orders.ts:42:15)");
    expect(output).toContain("at listOrders (src/use-cases/orders/list-orders.ts:18:20)");
    expect(output).not.toContain("node_modules");
    expect(output).not.toContain("node:internal");
    expect(output).not.toContain("thirdProjectFrame");

    const sqlLine = output.split("\n").find((line) => line.trim().startsWith("sql:"));

    expect(sqlLine).toBeDefined();
    expect(sqlLine!.replace(/^\s*sql:\s*/, "").length).toBeLessThanOrEqual(180);
  });

  it("logs via console.error outside production and stays silent in production", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    vi.stubEnv("NODE_ENV", "development");
    logDevClientError(new Error("client boom"), { service: "web", path: "/orders" });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]?.[0]).toContain("[web:error] /orders");

    spy.mockClear();
    vi.stubEnv("NODE_ENV", "production");
    logDevClientError(new Error("prod boom"), { service: "web", path: "/orders" });
    expect(spy).not.toHaveBeenCalled();

    spy.mockClear();
    vi.stubGlobal("__DEV__", false);
    vi.stubEnv("NODE_ENV", "development");
    logDevClientError(new Error("rn prod boom"), { service: "mobile" });
    expect(spy).not.toHaveBeenCalled();

    vi.stubGlobal("__DEV__", true);
    logDevClientError(new Error("rn dev boom"), { service: "mobile" });
    expect(spy).toHaveBeenCalledTimes(1);

    spy.mockClear();
    vi.unstubAllGlobals();
    const originalProcess = globalThis.process;

    try {
      vi.stubGlobal("process", undefined);
      logDevClientError(new Error("browser prod boom"), { service: "web" });
    } finally {
      vi.stubGlobal("process", originalProcess);
    }

    expect(spy).not.toHaveBeenCalled();

    logDevClientError(new Error("forced dev boom"), { enabled: true, service: "web" });
    expect(spy).toHaveBeenCalledTimes(1);

    spy.mockClear();
    logDevClientError(new Error("forced silent boom"), { service: "web", enabled: false });
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("normalizeError", () => {
  it("falls back to String() for undefined, symbols, and functions instead of empty messages", () => {
    expect(normalizeError(undefined).message).toBe("undefined");
    expect(normalizeError(Symbol("boom")).message).toBe("Symbol(boom)");
    expect(normalizeError(() => {}).message).toContain("=>");
  });
});
