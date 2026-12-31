/** Returns the current local calendar day as `YYYY-MM-DD`. */
export function todayIso(date = new Date()) {
  return date.toLocaleDateString("en-CA");
}

/** Returns the current calendar day as `YYYY-MM-DD` in an explicit IANA time zone (e.g. `"UTC"`, `"America/New_York"`). */
export function todayInTimeZone(timeZone: string, date = new Date()) {
  return date.toLocaleDateString("en-CA", { timeZone });
}

/**
 * Returns the earlier of the local calendar day and the given IANA time zone's calendar day (`YYYY-MM-DD`).
 * Useful for "not in the future" checks shared between client and UTC servers.
 */
export function earliestTodayIso(timeZone: string, date = new Date()) {
  const local = todayIso(date);
  const zoned = todayInTimeZone(timeZone, date);

  return local < zoned ? local : zoned;
}
