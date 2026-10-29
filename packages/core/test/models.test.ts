import { describe, expect, it } from "vitest";
import { costUsd, fallbackTier, MODEL_TIERS } from "../src/models";

describe("model routing", () => {
  it("maps tiers to the documented IDs, no Fable", () => {
    expect(MODEL_TIERS.small.id).toBe("claude-haiku-4-5");
    expect(MODEL_TIERS.mid.id).toBe("claude-sonnet-5-5");
    expect(MODEL_TIERS.top.id).toBe("claude-opus-5-5");
    expect(Object.values(MODEL_TIERS).some((m) => m.id.includes("fable"))).toBe(false);
  });

  it("falls back one tier up only", () => {
    expect(fallbackTier("small")).toBe("mid");
    expect(fallbackTier("mid")).toBe("top");
    expect(fallbackTier("top")).toBeNull();
  });

  it("prices a response including cache and web search", () => {
    const usd = costUsd(MODEL_TIERS.mid, {
      input_tokens: 1_000_000,
      output_tokens: 100_000,
      cache_creation_input_tokens: 200_000,
      cache_read_input_tokens: 500_000,
      server_tool_use: { web_search_requests: 3 },
    });
    // 2 + 1 (output 0.1M x 10) + 0.5 (0.2M x 2.5) + 0.05 (0.5M x 0.1, cache read 0.05x input) + 0.03
    expect(usd).toBeCloseTo(3.58, 6);
  });
});
