import { describe, expect, it, vi } from "vitest";
import { found, must, soft } from "../src/db/must";

// Audit D1, P6, W6: Supabase returns an error, it does not throw, so an unchecked write fails silently.
describe("must and soft: no database error passes silently", () => {
  it("must returns the data when there is no error", () => {
    expect(must({ data: [{ id: 1 }], error: null }, "load things")).toEqual([{ id: 1 }]);
    expect(must({ data: null, error: null }, "update thing")).toBeNull();
  });

  it("must throws with what was being done and the database's message", () => {
    expect(() => must({ data: null, error: { message: "permission denied for table x" } }, "outreach_messages update")).toThrow("outreach_messages update: permission denied for table x");
  });

  it("found treats 'no row' from a single-row read as null, and throws on any other error (audit W6)", () => {
    expect(found({ data: null, error: { message: "JSON object requested, multiple (or no) rows returned", code: "PGRST116" } }, "profiles read")).toBeNull();
    expect(found({ data: { id: 1 }, error: null }, "profiles read")).toEqual({ id: 1 });
    expect(() => found({ data: null, error: { message: "connection refused", code: "08006" } }, "profiles read")).toThrow("profiles read: connection refused");
  });

  it("soft logs the error and goes on, for writes that must never stop the work", () => {
    const log = vi.fn();
    expect(soft({ data: null, error: { message: "timeout", code: "57014" } }, "events insert", log)).toBeNull();
    expect(log).toHaveBeenCalledWith("events insert failed: timeout (57014)");
    expect(soft({ data: 5, error: null }, "events insert", log)).toBe(5);
    expect(log).toHaveBeenCalledTimes(1);
  });
});
