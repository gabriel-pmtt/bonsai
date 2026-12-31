// Drizzle wraps the driver error, so Postgres' code and constraint may sit on the error or on its cause.
export function isUniqueViolation(error: unknown, constraint?: string) {
  const pg = readPgError(error) ?? readPgError(causeOf(error));

  if (pg?.code !== "23505") return false;

  return constraint ? pg.constraint === constraint : true;
}

function readPgError(value: unknown) {
  if (!value || typeof value !== "object" || !("code" in value)) return undefined;

  const code = typeof value.code === "string" ? value.code : undefined;
  const constraint = "constraint" in value && typeof value.constraint === "string" ? value.constraint : undefined;

  return code ? { code, constraint } : undefined;
}

function causeOf(value: unknown) {
  return value && typeof value === "object" && "cause" in value ? value.cause : undefined;
}
