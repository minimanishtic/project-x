import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { NeedsKeyError } from "@app/core/env";
import { FixtureStore, MemoryLedger, VendorError } from "../src/base";
import { ClaudeAdapter } from "../src/claude";
import { MemoryTracer } from "../src/langfuse";

const Out = z.object({ verdict: z.enum(["fit", "no_fit"]), reason: z.string() });
const ctx = { userId: "u1", campaignId: "c1", step: "fit" };
const usage = { input_tokens: 1000, output_tokens: 200, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };

function fakeClient(impl: (params: Record<string, unknown>) => unknown) {
  return { messages: { parse: vi.fn(async (p: Record<string, unknown>) => impl(p)) } } as unknown as Anthropic & {
    messages: { parse: ReturnType<typeof vi.fn> };
  };
}
const ok = (model: string) => ({ stop_reason: "end_turn", parsed_output: { verdict: "fit", reason: "matches" }, usage, model });

async function rt(mode: "record" | "replay" | "off") {
  const dir = await mkdtemp(join(tmpdir(), "claude-fx-"));
  return { mode, fixtures: new FixtureStore(dir), ledger: new MemoryLedger(), retry: { sleep: async () => {}, random: () => 0 } };
}
const req = (tier: "small" | "mid" | "top" = "small") => ({
  tier, agent: "A5", promptVersion: "v1", system: "sys", user: "company X", schema: Out, maxTokens: 1000, ctx,
});

describe("ClaudeAdapter", () => {
  it("returns parsed output, logs cost to the ledger and a generation to the trace", async () => {
    const r = await rt("off");
    const client = fakeClient((p) => ok(p.model as string));
    const tracer = new MemoryTracer();
    const trace = tracer.trace("campaign");
    const res = await new ClaudeAdapter(r, "key", undefined, client).structured({ ...req("small"), trace });
    expect(res.output).toEqual({ verdict: "fit", reason: "matches" });
    expect(res.model).toBe("claude-haiku-4-5");
    // Haiku 4.5: 1000 in x $1 + 200 out x $5 per MTok
    expect(res.costUsd).toBeCloseTo(0.002, 9);
    expect(r.ledger.entries[0]).toMatchObject({ vendor: "anthropic", isFixture: false, step: "fit" });
    expect(tracer.traces[0]!.generations[0]).toMatchObject({ name: "A5", model: "claude-haiku-4-5" });
  });

  it("sends adaptive thinking and effort only to adaptive models, with automatic caching", async () => {
    const r = await rt("off");
    const client = fakeClient((p) => ok(p.model as string));
    await new ClaudeAdapter(r, "key", undefined, client).structured(req("small"));
    await new ClaudeAdapter(r, "key", undefined, client).structured({ ...req("top"), effort: "high" });
    const [small, top] = client.messages.parse.mock.calls.map((c) => c[0] as Record<string, any>) as [Record<string, any>, Record<string, any>];
    expect(small.thinking).toBeUndefined();
    expect(small.output_config.effort).toBeUndefined();
    expect(top.thinking).toEqual({ type: "adaptive" });
    expect(top.output_config.effort).toBe("high");
    expect(top.cache_control).toEqual({ type: "ephemeral" });
    expect(top.output_config.format.type).toBe("json_schema");
  });

  it("adds the web search server tool with a max_uses cap when asked", async () => {
    const r = await rt("off");
    const client = fakeClient((p) => ok(p.model as string));
    await new ClaudeAdapter(r, "key", undefined, client).structured({ ...req("mid"), maxWebSearches: 8 });
    const p = client.messages.parse.mock.calls[0]![0] as Record<string, any>;
    expect(p.tools).toEqual([{ type: "web_search_20260209", name: "web_search", max_uses: 8 }]);
  });

  it("gives Haiku 4.5 the basic web search tool (dynamic filtering needs Claude 4.6+)", async () => {
    const r = await rt("off");
    const client = fakeClient((p) => ok(p.model as string));
    await new ClaudeAdapter(r, "key", undefined, client).structured({ ...req("small"), maxWebSearches: 8 });
    const p = client.messages.parse.mock.calls[0]![0] as Record<string, any>;
    expect(p.model).toBe("claude-haiku-4-5");
    expect(p.tools).toEqual([{ type: "web_search_20250305", name: "web_search", max_uses: 8 }]);
  });

  it("continues a paused turn by sending the paused message back, and bills every request", async () => {
    const r = await rt("off");
    const paused = { stop_reason: "pause_turn", parsed_output: null, content: [{ type: "server_tool_use", id: "s1", name: "web_search", input: { query: "x" } }], usage: { ...usage, server_tool_use: { web_search_requests: 3 } }, model: "claude-sonnet-5-5" };
    let n = 0;
    const client = fakeClient(() => (n++ === 0 ? paused : { ...ok("claude-sonnet-5-5"), usage: { ...usage, server_tool_use: { web_search_requests: 2 } } }));
    const res = await new ClaudeAdapter(r, "key", undefined, client).structured({ ...req("mid"), maxWebSearches: 8 });
    expect(res.output).toEqual({ verdict: "fit", reason: "matches" });
    const second = client.messages.parse.mock.calls[1]![0] as Record<string, any>;
    expect(second.messages).toHaveLength(2);
    expect(second.messages[1]).toEqual({ role: "assistant", content: paused.content });
    // Sonnet 5.5: 2 x (1000 in x $2 + 200 out x $10) per MTok + 5 searches x $0.01
    expect(res.costUsd).toBeCloseTo(2 * 0.004 + 0.05, 9);
  });

  it("returns the search trace (query and result URLs) across paused turns", async () => {
    const r = await rt("off");
    const block = (id: string, q: string, urls: string[]) => [
      { type: "server_tool_use", id, name: "web_search", input: { query: q } },
      { type: "web_search_tool_result", tool_use_id: id, content: urls.map((url) => ({ type: "web_search_result", url, title: "t" })) },
    ];
    let n = 0;
    const client = fakeClient(() =>
      n++ === 0
        ? { stop_reason: "pause_turn", parsed_output: null, content: block("s1", "acme funding", ["https://news.example/a"]), usage, model: "claude-haiku-4-5" }
        : { ...ok("claude-haiku-4-5"), content: [...block("s2", "acme hiring product", ["https://jobs.example/1", "https://blog.example/2"]), { type: "web_search_tool_result", tool_use_id: "s3", content: { type: "web_search_tool_result_error", error_code: "max_uses_exceeded" } }] },
    );
    const res = await new ClaudeAdapter(r, "key", undefined, client).structured({ ...req("small"), maxWebSearches: 3 });
    expect(res.searches).toEqual([
      { query: "acme funding", urls: ["https://news.example/a"] },
      { query: "acme hiring product", urls: ["https://jobs.example/1", "https://blog.example/2"] },
      { query: "", urls: [] },
    ]);
  });

  it("gives up after repeated pauses instead of looping", async () => {
    const r = await rt("off");
    const client = fakeClient(() => ({ stop_reason: "pause_turn", parsed_output: null, content: [], usage, model: "claude-sonnet-5-5" }));
    await expect(new ClaudeAdapter(r, "key", undefined, client).structured(req("mid"))).rejects.toThrow(/still paused/);
    expect(client.messages.parse).toHaveBeenCalledTimes(4);
  });

  it("retries overload, then falls back one tier up (small to mid)", async () => {
    const r = await rt("off");
    const overloaded = new Anthropic.APIError(529, undefined, "overloaded", new Headers());
    const client = fakeClient((p) => {
      if (p.model === "claude-haiku-4-5") throw overloaded;
      return ok(p.model as string);
    });
    const res = await new ClaudeAdapter(r, "key", undefined, client).structured(req("small"));
    expect(res.fellBack).toBe(true);
    expect(res.model).toBe("claude-sonnet-5-5");
    expect(client.messages.parse.mock.calls.filter((c) => c[0].model === "claude-haiku-4-5")).toHaveLength(5);
  });

  it("never falls back from the top tier", async () => {
    const r = await rt("off");
    const client = fakeClient(() => {
      throw new Anthropic.APIError(529, undefined, "overloaded", new Headers());
    });
    await expect(new ClaudeAdapter(r, "key", undefined, client).structured(req("top"))).rejects.toBeInstanceOf(VendorError);
    expect(client.messages.parse.mock.calls.every((c) => c[0].model === "claude-opus-5-5")).toBe(true);
  });

  it("does not retry a 400 and routes refusals to a human", async () => {
    const r = await rt("off");
    const bad = fakeClient(() => {
      throw new Anthropic.APIError(400, undefined, "bad", new Headers());
    });
    await expect(new ClaudeAdapter(r, "key", undefined, bad).structured(req("mid"))).rejects.toMatchObject({ errorClass: "terminal" });
    expect(bad.messages.parse).toHaveBeenCalledTimes(1);

    const refused = fakeClient(() => ({ stop_reason: "refusal", parsed_output: null, usage, model: "m" }));
    await expect(new ClaudeAdapter(r, "key", undefined, refused).structured(req("mid"))).rejects.toMatchObject({ errorClass: "needs_human" });
  });

  it("checks the budget before each live call and stops when it throws", async () => {
    const r = await rt("off");
    const client = fakeClient((p) => ok(p.model as string));
    const budget = { beforeCall: vi.fn().mockRejectedValue(new VendorError("DEV_MAX_LLM_USD reached", "budget", "terminal")) };
    await expect(new ClaudeAdapter(r, "key", budget, client).structured(req("small"))).rejects.toThrow("DEV_MAX_LLM_USD");
    expect(client.messages.parse).not.toHaveBeenCalled();
  });

  it("records a fixture, then replays it without a key or a client call", async () => {
    const r = await rt("record");
    const client = fakeClient((p) => ok(p.model as string));
    await new ClaudeAdapter(r, "key", undefined, client).structured(req("small"));
    const replay = { ...r, mode: "replay" as const, ledger: new MemoryLedger() };
    const client2 = fakeClient(() => {
      throw new Error("should not be called");
    });
    const res = await new ClaudeAdapter(replay, undefined, undefined, client2).structured(req("small"));
    expect(res.output.verdict).toBe("fit");
    expect(replay.ledger.entries[0]!.isFixture).toBe(true);
  });

  it("refuses a live call without ANTHROPIC_API_KEY", async () => {
    const r = await rt("off");
    await expect(new ClaudeAdapter(r, undefined).structured(req("small"))).rejects.toBeInstanceOf(NeedsKeyError);
  });

  it("rejects a replayed fixture whose stored output no longer validates", async () => {
    const r = await rt("record");
    const client = fakeClient((p) => ok(p.model as string));
    await new ClaudeAdapter(r, "key", undefined, client).structured(req("small"));
    const { readdir, readFile, writeFile } = await import("node:fs/promises");
    const dir = join((r.fixtures as unknown as { dir: string }).dir, "anthropic", "A5@v1");
    const file = join(dir, (await readdir(dir))[0]!);
    const rec = JSON.parse(await readFile(file, "utf8"));
    rec.result.output = { verdict: "maybe" };
    await writeFile(file, JSON.stringify(rec));
    const replay = { ...r, mode: "replay" as const };
    await expect(new ClaudeAdapter(replay, undefined).structured(req("small"))).rejects.toMatchObject({ errorClass: "needs_human" });
  });
});

describe("verifyKey: a free check that Anthropic accepts the key", () => {
  const modelsClient = (list: () => unknown) => ({ models: { list: vi.fn(async () => list()) } }) as unknown as Anthropic;

  it("lists one model and reports it, with no message request", async () => {
    const client = modelsClient(() => ({ data: [{ id: "claude-haiku-4-5" }] }));
    expect(await new ClaudeAdapter(await rt("off"), "key", undefined, client).verifyKey()).toBe("accepted; a model is visible (claude-haiku-4-5)");
    expect((client.models.list as unknown as ReturnType<typeof vi.fn>).mock.calls[0]![0]).toEqual({ limit: 1 });
  });

  it("says plainly when Anthropic rejects the key, without repeating the key", async () => {
    const client = modelsClient(() => {
      throw Anthropic.APIError.generate(401, { type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }, "invalid x-api-key", new Headers());
    });
    await expect(new ClaudeAdapter(await rt("off"), "sk-ant-secret", undefined, client).verifyKey()).rejects.toThrow("rejected by Anthropic (HTTP 401 invalid x-api-key): the key is wrong, deleted or disabled");
  });

  it("needs a key", async () => {
    await expect(new ClaudeAdapter(await rt("off"), undefined).verifyKey()).rejects.toThrow(NeedsKeyError);
  });
});

