import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { FixtureStore, MemoryLedger, VendorError, callVendor, type ResultCache } from "../src/base";
import { ClaudeAdapter } from "../src/claude";
import { cutText, repairStructured } from "../src/claude/repair";

// D179: limits the API does not enforce are repaired after the call, and paid calls are saved for reuse.
const Scores = z.object({
  scores: z.array(z.object({ id: z.string(), score: z.number().min(0).max(100), reason: z.string().max(40) })).max(2),
  summary: z.string().max(30),
});

describe("repairStructured", () => {
  it("cuts long text, drops extra list items and clamps numbers, then validates", () => {
    const raw = {
      scores: [
        { id: "a", score: 140, reason: "a reason that is far longer than forty characters allows" },
        { id: "b", score: -5, reason: "short" },
        { id: "c", score: 50, reason: "extra" },
      ],
      summary: "fine",
    };
    const r = repairStructured(Scores, raw);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.data.scores).toHaveLength(2);
    expect(r.data.scores[0]!.score).toBe(100);
    expect(r.data.scores[1]!.score).toBe(0);
    expect(r.data.scores[0]!.reason.length).toBeLessThanOrEqual(40);
    expect(r.data.scores[0]!.reason.endsWith("…")).toBe(true);
    expect(r.repairs.length).toBeGreaterThanOrEqual(4);
    expect(raw.scores).toHaveLength(3); // input untouched
  });

  it("does not invent missing fields or fix wrong types", () => {
    const r = repairStructured(Scores, { scores: [{ id: "a", score: "high", reason: "x" }] });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.issues.join(" ")).toMatch(/summary|score/);
  });

  it("cutText never exceeds the limit and prefers a word break", () => {
    expect(cutText("one two three four five", 12)).toBe("one two…");
    expect(cutText("short", 12)).toBe("short");
    expect(cutText("x".repeat(50), 10).length).toBe(10);
  });
});

const usage = { input_tokens: 1000, output_tokens: 200, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };
const ctx = { userId: "u1", campaignId: "c1", step: "fit" };

class MemoryCache implements ResultCache {
  store = new Map<string, unknown>();
  async get(k: string) {
    return this.store.has(k) ? { result: this.store.get(k) } : null;
  }
  async set(k: string, e: { result: unknown }) {
    this.store.set(k, e.result);
  }
}

async function rt(cache?: ResultCache) {
  const dir = await mkdtemp(join(tmpdir(), "repair-fx-"));
  return { mode: "off" as const, fixtures: new FixtureStore(dir), ledger: new MemoryLedger(), retry: { sleep: async () => {}, random: () => 0 }, cache };
}

function client(outputs: unknown[]) {
  const parse = vi.fn(async (p: Record<string, unknown>) => ({ stop_reason: "end_turn", parsed_output: outputs.shift(), usage, model: p.model }));
  return { c: { messages: { parse } } as unknown as Anthropic, parse };
}
const req = { tier: "small" as const, agent: "A5", promptVersion: "v1", system: "sys", user: "company X", schema: Scores, maxTokens: 1000, ctx };

describe("ClaudeAdapter structured output (D179)", () => {
  it("repairs an over-long answer instead of failing, and logs the paid call first", async () => {
    const r = await rt();
    const { c, parse } = client([{ scores: [{ id: "a", score: 70, reason: "y".repeat(80) }], summary: "ok" }]);
    const res = await new ClaudeAdapter(r, "key", undefined, c).structured(req);
    expect(res.output.scores[0]!.reason.length).toBeLessThanOrEqual(40);
    expect(parse).toHaveBeenCalledTimes(1);
    expect(r.ledger.entries).toHaveLength(1);
  });

  it("makes one corrective call for what cannot be repaired, then succeeds", async () => {
    const r = await rt();
    const { c, parse } = client([{ scores: [] }, { scores: [], summary: "fixed" }]);
    const res = await new ClaudeAdapter(r, "key", undefined, c).structured(req);
    expect(res.output.summary).toBe("fixed");
    expect(parse).toHaveBeenCalledTimes(2);
    const second = parse.mock.calls[1]![0] as { messages: { content: { text: string }[] }[] };
    const first = parse.mock.calls[0]![0] as { messages: { content: { text: string }[] }[] };
    // Same input block (read from the prompt cache), correction in a tail block (D203).
    expect(second.messages[0]!.content[0]!.text).toBe(first.messages[0]!.content[0]!.text);
    expect(second.messages[0]!.content[1]!.text).toMatch(/failed validation[\s\S]*summary/);
    expect(r.ledger.entries).toHaveLength(2); // both calls were paid and logged
  });

  it("fails as needs_human after the corrective call also fails", async () => {
    const r = await rt();
    const { c } = client([{ scores: [] }, { scores: [] }]);
    const err = await new ClaudeAdapter(r, "key", undefined, c).structured(req).catch((e) => e);
    expect(err).toBeInstanceOf(VendorError);
    expect((err as VendorError).errorClass).toBe("needs_human");
  });

  it("reuses a saved answer on a repeat call: no second request, cost 0", async () => {
    const cache = new MemoryCache();
    const r = await rt(cache);
    const { c, parse } = client([{ scores: [], summary: "first" }]);
    const a = new ClaudeAdapter(r, "key", undefined, c);
    const first = await a.structured(req);
    const again = await a.structured(req);
    expect(parse).toHaveBeenCalledTimes(1);
    expect(again.output).toEqual(first.output);
    expect(first.costUsd).toBeGreaterThan(0);
    expect(again.costUsd).toBe(0);
    expect(r.ledger.entries[1]).toMatchObject({ step: "fit:cached", costUsd: 0 });
  });
});

describe("callVendor result cache", () => {
  it("does not save results rejected by cacheIf (for example an empty capped answer)", async () => {
    const cache = new MemoryCache();
    const r = await rt(cache);
    const live = vi.fn(async () => ({ result: [] as string[], units: 0, costUsd: 0 }));
    const call = { vendor: "apify", operation: "jobs", request: { q: "pmm" }, ctx, live, cacheTtlHours: 24, cacheIf: (x: string[]) => x.length > 0 };
    await callVendor(r, call);
    await callVendor(r, call);
    expect(live).toHaveBeenCalledTimes(2);
    expect(cache.store.size).toBe(0);
  });

  it("ignores the cache unless the call opts in", async () => {
    const cache = new MemoryCache();
    const r = await rt(cache);
    const live = vi.fn(async () => ({ result: "sent", units: 1, costUsd: 0 }));
    await callVendor(r, { vendor: "resend", operation: "send", request: { to: "a" }, ctx, live });
    await callVendor(r, { vendor: "resend", operation: "send", request: { to: "a" }, ctx, live });
    expect(live).toHaveBeenCalledTimes(2);
  });
});

describe("ClaudeAdapter search errors and cut-off answers (D182)", () => {
  const rateLimited = [{ type: "web_search_tool_result", tool_use_id: "s1", content: { type: "web_search_tool_result_error", error_code: "too_many_requests" } }];

  it("asks again after a wait when web search was rate-limited, and does not save the degraded answer", async () => {
    const cache = new MemoryCache();
    const sleeps: number[] = [];
    const r = { ...(await rt(cache)), retry: { sleep: async (ms: number) => void sleeps.push(ms), random: () => 0 } };
    const replies = [
      { stop_reason: "end_turn", parsed_output: { scores: [], summary: "thin" }, content: rateLimited, usage },
      { stop_reason: "end_turn", parsed_output: { scores: [], summary: "researched" }, content: [], usage },
    ];
    const parse = vi.fn(async (p: Record<string, unknown>) => ({ ...replies.shift()!, model: p.model }));
    const res = await new ClaudeAdapter(r, "key", undefined, { messages: { parse } } as unknown as Anthropic).structured(req);
    expect(res.output.summary).toBe("researched");
    expect(sleeps).toEqual([30_000]);
    expect(r.ledger.entries).toHaveLength(2); // the degraded call was paid and logged too
    expect([...cache.store.values()].map((v) => (v as { output: { summary: string } }).output.summary)).toEqual(["researched"]);
  });

  it("retries a cut-off answer once with double the output room", async () => {
    const r = await rt();
    const replies = [
      { stop_reason: "max_tokens", parsed_output: { __unparseable: true }, content: [], usage },
      { stop_reason: "end_turn", parsed_output: { scores: [], summary: "complete" }, content: [], usage },
    ];
    const parse = vi.fn(async (p: Record<string, unknown>) => ({ ...replies.shift()!, model: p.model }));
    const res = await new ClaudeAdapter(r, "key", undefined, { messages: { parse } } as unknown as Anthropic).structured(req);
    expect(res.output.summary).toBe("complete");
    expect((parse.mock.calls[1]![0] as { max_tokens: number }).max_tokens).toBe(2000);
    expect(r.ledger.entries).toHaveLength(2); // the cut-off call is logged as paid
  });
});
