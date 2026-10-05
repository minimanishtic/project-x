import { describe, expect, it, vi } from "vitest";
import { pgrstRetryFetch } from "../src/db/retry-fetch";

const res = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const noSleep = { sleep: async () => {} };

describe("PostgREST no-connection retry", () => {
  it("retries PGRST003 pool timeouts and returns the eventual success", async () => {
    const inner = vi.fn().mockResolvedValueOnce(res(504, { code: "PGRST003", message: "Timed out acquiring connection from connection pool." })).mockResolvedValueOnce(res(201, [{ id: 1 }]));
    const r = await pgrstRetryFetch(inner as never, noSleep)("http://x/rest/v1/t", { method: "POST", body: "{}" });
    expect(r.status).toBe(201);
    expect(inner).toHaveBeenCalledTimes(2);
  });

  it("does not retry errors where the request reached the database", async () => {
    const inner = vi.fn().mockResolvedValue(res(409, { code: "23505", message: "duplicate key" }));
    expect((await pgrstRetryFetch(inner as never, noSleep)("http://x", { method: "POST", body: "{}" })).status).toBe(409);
    const gw = vi.fn().mockResolvedValue(res(504, { message: "gateway timeout" }));
    expect((await pgrstRetryFetch(gw as never, noSleep)("http://x", { method: "POST", body: "{}" })).status).toBe(504);
    expect(gw).toHaveBeenCalledTimes(1);
  });

  it("gives up after the attempt limit and returns the last response", async () => {
    const inner = vi.fn().mockImplementation(async () => res(503, { code: "PGRST001" }));
    const r = await pgrstRetryFetch(inner as never, { ...noSleep, attempts: 3 })("http://x", {});
    expect(r.status).toBe(503);
    expect(inner).toHaveBeenCalledTimes(3);
  });
});
