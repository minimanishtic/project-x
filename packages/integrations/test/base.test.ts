import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { NeedsKeyError } from "@app/core/env";
import {
  callVendor,
  canonicalJson,
  classifyHttpStatus,
  FixtureMissingError,
  FixtureStore,
  MemoryLedger,
  requestHash,
  TokenBucket,
  VendorError,
  withRetry,
} from "../src/base";

const ctx = { userId: "u1", campaignId: "c1", step: "test" };
const noSleep = { sleep: async () => {}, random: () => 0.5 };

describe("classifyHttpStatus", () => {
  it("retries 429 and 5xx, not 4xx", () => {
    expect(classifyHttpStatus(429)).toBe("retryable");
    expect(classifyHttpStatus(503)).toBe("retryable");
    expect(classifyHttpStatus(400)).toBe("terminal");
    expect(classifyHttpStatus(401)).toBe("terminal");
  });
});

describe("withRetry", () => {
  it("retries retryable errors up to maxAttempts", async () => {
    const fn = vi.fn().mockRejectedValue(new VendorError("busy", "x", "retryable", 429));
    await expect(withRetry(fn, { maxAttempts: 5, ...noSleep })).rejects.toThrow("busy");
    expect(fn).toHaveBeenCalledTimes(5);
  });

  it("does not retry terminal errors", async () => {
    const fn = vi.fn().mockRejectedValue(new VendorError("bad", "x", "terminal", 400));
    await expect(withRetry(fn, noSleep)).rejects.toThrow("bad");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("returns after a transient failure", async () => {
    const fn = vi.fn().mockRejectedValueOnce(new VendorError("t", "x", "retryable", 503)).mockResolvedValue("ok");
    await expect(withRetry(fn, noSleep)).resolves.toBe("ok");
  });

  it("uses exponential backoff with jitter and honours retry-after", async () => {
    const delays: number[] = [];
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new VendorError("t", "x", "retryable", 503))
      .mockRejectedValueOnce(new VendorError("t", "x", "retryable", 429, 4000))
      .mockResolvedValue("ok");
    await withRetry(fn, { baseDelayMs: 100, random: () => 1, sleep: async (ms) => void delays.push(ms) });
    expect(delays).toEqual([100, 4000]);
  });
});

describe("TokenBucket", () => {
  it("allows bursts up to capacity then refills", () => {
    let t = 0;
    const b = new TokenBucket(2, 1, () => t);
    expect(b.tryTake()).toBe(true);
    expect(b.tryTake()).toBe(true);
    expect(b.tryTake()).toBe(false);
    t = 1000;
    expect(b.tryTake()).toBe(true);
  });
});

describe("fixtures", () => {
  it("hashes requests independent of key order", () => {
    expect(canonicalJson({ b: 1, a: { d: 2, c: 3 } })).toBe('{"a":{"c":3,"d":2},"b":1}');
    expect(requestHash({ a: 1, b: 2 })).toBe(requestHash({ b: 2, a: 1 }));
  });
});

describe("callVendor", () => {
  async function runtime(mode: "record" | "replay" | "off") {
    const dir = await mkdtemp(join(tmpdir(), "fx-"));
    return { mode, fixtures: new FixtureStore(dir), ledger: new MemoryLedger(), retry: noSleep };
  }

  it("records then replays without a live call, logging cost both times", async () => {
    const rec = await runtime("record");
    const live = vi.fn().mockResolvedValue({ result: { answer: 42 }, units: 10, costUsd: 0.01 });
    const call = { vendor: "demo", operation: "ask", request: { q: "x" }, ctx, live, requiredKey: { name: "DEMO_KEY", value: "k" } };
    expect(await callVendor(rec, call)).toEqual({ answer: 42 });

    const replay = { ...rec, mode: "replay" as const, ledger: new MemoryLedger() };
    const live2 = vi.fn();
    expect(await callVendor(replay, { ...call, live: live2, requiredKey: { name: "DEMO_KEY", value: undefined } })).toEqual({ answer: 42 });
    expect(live2).not.toHaveBeenCalled();
    expect(replay.ledger.entries[0]).toMatchObject({ vendor: "demo", costUsd: 0.01, isFixture: true });
    expect(rec.ledger.entries[0]).toMatchObject({ isFixture: false, units: 10 });
  });

  it("fails clearly in replay when no fixture exists", async () => {
    const rt = await runtime("replay");
    await expect(
      callVendor(rt, { vendor: "demo", operation: "ask", request: { q: "missing" }, ctx, live: vi.fn() }),
    ).rejects.toBeInstanceOf(FixtureMissingError);
  });

  it("refuses a live call without its key", async () => {
    const rt = await runtime("off");
    const live = vi.fn();
    await expect(
      callVendor(rt, { vendor: "demo", operation: "ask", request: {}, ctx, live, requiredKey: { name: "DEMO_KEY", value: undefined } }),
    ).rejects.toBeInstanceOf(NeedsKeyError);
    expect(live).not.toHaveBeenCalled();
  });
});
