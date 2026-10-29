// Model routing and prices (SPEC 11.1, D19). Read from the official docs, never from memory.
// Sources, accessed 2026-10-04:
//   https://platform.claude.com/docs/en/about-claude/models/overview
//   https://platform.claude.com/docs/en/about-claude/pricing
// Structured outputs support confirmed for all three IDs below:
//   https://platform.claude.com/docs/en/build-with-claude/structured-outputs
// No Fable models in V1 (D19).

export type ModelTier = "small" | "mid" | "top";

export interface ModelPrice {
  /** USD per million tokens */
  input: number;
  output: number;
  cacheWrite5m: number;
  cacheWrite1h: number;
  cacheRead: number;
}

export interface ModelSpec {
  id: string;
  label: string;
  price: ModelPrice;
  /** "adaptive" models take thinking {type:"adaptive"} and output_config.effort; "extended" models take neither. */
  thinking: "adaptive" | "extended";
  defaultEffort?: "low" | "medium" | "high";
  maxOutputTokens: number;
  /** Retirement commitment from the models overview ("not sooner than"). */
  notRetiredBefore: string;
  /**
   * Web search tool version. Dynamic filtering (web_search_20260209) needs Claude 4.6 or later; older models take
   * the basic tool. https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool (accessed 2026-10-05)
   */
  webSearchTool: "web_search_20250305" | "web_search_20260209";
}

export const MODELS_DOC_ACCESSED = "2026-10-04";

export const MODEL_TIERS: Record<ModelTier, ModelSpec> = {
  small: {
    id: "claude-haiku-4-5",
    label: "Claude Haiku 4.5",
    price: { input: 1, output: 5, cacheWrite5m: 1.25, cacheWrite1h: 2, cacheRead: 0.1 },
    thinking: "extended",
    maxOutputTokens: 64_000,
    // DECISION-NEEDED: Haiku 4.5 retirement is "not sooner than 2026-10-15". Re-check the deprecations page before
    // launch and pick a successor small model if one is announced (QUESTIONS Q15).
    notRetiredBefore: "2026-10-15",
    webSearchTool: "web_search_20250305",
  },
  mid: {
    id: "claude-sonnet-5-5",
    label: "Claude Sonnet 5.5",
    // Cache reads are 0.05x input on Sonnet 5.5 and Opus 5.5 (https://platform.claude.com/docs/en/build-with-claude/prompt-caching, read 2026-10-29).
    price: { input: 2, output: 10, cacheWrite5m: 2.5, cacheWrite1h: 4, cacheRead: 0.1 },
    thinking: "adaptive",
    defaultEffort: "high",
    maxOutputTokens: 128_000,
    notRetiredBefore: "2027-09-28",
    webSearchTool: "web_search_20260209",
  },
  top: {
    id: "claude-opus-5-5",
    label: "Claude Opus 5.5",
    // Cache reads on Opus 5.5 are 0.05x base input (pricing page footnote 2).
    price: { input: 4, output: 20, cacheWrite5m: 5, cacheWrite1h: 8, cacheRead: 0.2 },
    thinking: "adaptive",
    defaultEffort: "medium",
    maxOutputTokens: 128_000,
    notRetiredBefore: "2027-09-22",
    webSearchTool: "web_search_20260209",
  },
};

/** Server tool fees (pricing page): web search $10 per 1,000 searches; web fetch has no extra charge. */
export const WEB_SEARCH_USD_PER_SEARCH = 10 / 1000;

/** SPEC 11.5: small and mid may fall back one tier up during sustained errors; top never falls back. */
export function fallbackTier(tier: ModelTier): ModelTier | null {
  return tier === "small" ? "mid" : tier === "mid" ? "top" : null;
}

export interface TokenUsage {
  input_tokens: number;
  output_tokens: number;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  server_tool_use?: { web_search_requests?: number | null } | null;
}

/** Cost in USD for one response. Cache writes are priced at the 5-minute rate (our default TTL). */
export function costUsd(spec: ModelSpec, usage: TokenUsage): number {
  const p = spec.price;
  const perTok = (n: number | null | undefined, rate: number) => ((n ?? 0) * rate) / 1_000_000;
  return (
    perTok(usage.input_tokens, p.input) +
    perTok(usage.cache_creation_input_tokens, p.cacheWrite5m) +
    perTok(usage.cache_read_input_tokens, p.cacheRead) +
    perTok(usage.output_tokens, p.output) +
    (usage.server_tool_use?.web_search_requests ?? 0) * WEB_SEARCH_USD_PER_SEARCH
  );
}
