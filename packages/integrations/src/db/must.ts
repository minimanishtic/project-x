// Supabase returns an error, it does not throw. A call whose result is thrown away hides a failed write (audit D1,
// P6, W6: about 90 such writes). Every database call's result goes through one of these; a lint rule
// (eslint.config.mjs, no-restricted-syntax) flags an awaited call whose result is discarded.

interface Result<T> {
  data: T;
  error: { message: string; code?: string } | null;
}

/** Stops on a database error: throws with what was being done and the database's message. Returns the data. */
export function must<T>(r: Result<T>, what: string): T {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data;
}

/**
 * For a write that must never stop the work (an analytics event, a clean-up inside an error handler): the error is
 * logged, never hidden, and the work goes on. Returns the data, or null when the call failed.
 */
export function soft<T>(r: Result<T>, what: string, log: (line: string) => void = (line) => console.error(line)): T | null {
  if (!r.error) return r.data;
  log(`${what} failed: ${r.error.message}${r.error.code ? ` (${r.error.code})` : ""}`);
  return null;
}

/**
 * For a `.single()` read where "no row" is a normal answer (a profile not created yet, a gate already gone): returns
 * null when no row matched, and throws on any other error. PostgREST reports "not exactly one row" as PGRST116
 * (https://supabase.com/docs/reference/javascript/single). Before audit W6 every read error was taken as "no data",
 * so a database outage on the dashboard sent a user with a live search to onboarding.
 */
export function found<T>(r: Result<T>, what: string): T | null {
  if (r.error?.code === "PGRST116") return null;
  return must(r, what);
}
