// Claude adapter (BUILD_PLAN 0.8). The only place the Anthropic SDK is used (ESLint enforces it).
// Docs (accessed 2026-10-04):
//   Structured outputs: https://platform.claude.com/docs/en/build-with-claude/structured-outputs
//   Models and prices:  https://platform.claude.com/docs/en/about-claude/models/overview,
//                       https://platform.claude.com/docs/en/about-claude/pricing
//   Prompt caching:     https://platform.claude.com/docs/en/build-with-claude/prompt-caching
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import { costUsd, fallbackTier, MODEL_TIERS, type ModelSpec, type ModelTier } from "@app/core";
import { NeedsKeyError } from "@app/core/env";
import { callVendor, type AdapterRuntime, type CallContext } from "../base/call";
import { classifyHttpStatus, VendorError } from "../base/errors";
import type { TraceHandle } from "../langfuse";
import { repairStructured } from "./repair";

export type Effort = "low" | "medium" | "high" | "xhigh" | "max";

export interface StructuredRequest<S extends z.ZodType> {
  tier: ModelTier;
  agent: string;
  promptVersion: string;
  /** Stable prefix (agent prompt, engine section, user profile). Cached automatically. */
  system: string;
  /** Volatile content last (company context, fetched pages as quoted data). */
  user: string;
  /**
   * Reviewer feedback or a revise request added on a retry. Sent as its own block after `user`, so a retry reads the
   * unchanged system prompt and `user` from the prompt cache (D203).
   */
  userTail?: string;
  schema: S;
  maxTokens: number;
  effort?: Effort;
  /** Server-side web search budget for this call (SPEC 13: max 8 per company). 0 or undefined = no search. */
  maxWebSearches?: number;
  ctx: CallContext;
  trace?: TraceHandle;
}

export interface StructuredResult<T> {
  output: T;
  model: string;
  tier: ModelTier;
  costUsd: number;
  usage: Anthropic.Usage;
  fellBack: boolean;
  /** Web searches Claude ran for this answer: query and result URLs, in order (empty when none). */
  searches?: SearchTrace[];
  /** error_code of every web search that failed in this answer (D183). */
  searchErrors?: string[];
}

export interface SearchTrace {
  query: string;
  urls: string[];
}

/** Called before every live LLM call. Throws to stop (DEV_MAX_LLM_USD, campaign budget). */
export interface BudgetCheck {
  beforeCall(ctx: CallContext): Promise<void>;
}

interface RawResult {
  /** True when callVendor returned a saved answer: nothing was paid for this call. */
  cached?: boolean;
  output: unknown;
  usage: Anthropic.Usage;
  model: string;
  searches?: SearchTrace[];
  /** error_code of every web search that failed inside this answer (D182), for example too_many_requests. */
  searchErrors?: string[];
}

/** Answer cut off by max_tokens (D182): retried once with more room. */
export class OutputTruncatedError extends VendorError {
  constructor(reason: string, public readonly usage?: Anthropic.Usage) {
    super(`Output truncated (${reason}).`, "anthropic", "terminal");
    this.name = "OutputTruncatedError";
  }
}

/** Search errors that mean the answer was written without its research (D182): wait and ask again. */
const TRANSIENT_SEARCH_ERRORS = new Set(["too_many_requests", "unavailable"]);
const SEARCH_RETRY_WAIT_MS = [30_000, 90_000];

/**
 * Web search errors arrive inside a 200 response as a web_search_tool_result whose content is an error object.
 * https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool ("Errors")
 */
export function searchErrors(content: unknown[]): string[] {
  const out: string[] = [];
  for (const b of content as { type?: string; content?: { type?: string; error_code?: string } }[]) {
    if (b.type === "web_search_tool_result" && b.content && !Array.isArray(b.content) && b.content.type === "web_search_tool_result_error") {
      out.push(b.content.error_code ?? "unknown");
    }
  }
  return out;
}

/**
 * Pairs each web_search server_tool_use block (the query) with its web_search_tool_result block (the URLs).
 * Works for direct and dynamic-filtering calls (nested pairs share the same block types).
 * https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool ("Response")
 */
export function searchTrace(content: unknown[]): SearchTrace[] {
  const queries = new Map<string, string>();
  const out: SearchTrace[] = [];
  for (const b of content as { type?: string; id?: string; name?: string; input?: { query?: string }; tool_use_id?: string; content?: unknown }[]) {
    if (b.type === "server_tool_use" && b.name === "web_search" && b.id) queries.set(b.id, b.input?.query ?? "");
    if (b.type === "web_search_tool_result" && b.tool_use_id) {
      const urls = Array.isArray(b.content) ? (b.content as { url?: string }[]).map((r) => r.url).filter((u): u is string => !!u) : [];
      out.push({ query: queries.get(b.tool_use_id) ?? "", urls });
    }
  }
  return out;
}

/** Same request within this window returns the saved answer (D179): a restart or retry does not pay twice. */
export const LLM_CACHE_TTL_HOURS = 72;

const UNPARSEABLE = { __unparseable: true } as const;

export class ClaudeAdapter {
  private client: Anthropic | undefined;

  constructor(
    private readonly rt: AdapterRuntime,
    private readonly apiKey: string | undefined, // NEEDS-KEY: ANTHROPIC_API_KEY
    private readonly budget?: BudgetCheck,
    injected?: Anthropic, // tests only
  ) {
    this.client = injected;
  }

  private sdk(): Anthropic {
    // Our own retry layer handles backoff (base/retry.ts), so SDK retries are off to avoid double retrying.
    this.client ??= new Anthropic({ apiKey: this.apiKey, maxRetries: 0, timeout: 10 * 60 * 1000 });
    return this.client;
  }

  /**
   * Free check that Anthropic accepts the key (worker diagnostics): lists one model through the Models API
   * (GET /v1/models, `client.models.list`), with no message request and no tokens used.
   * Models: https://platform.claude.com/docs/en/about-claude/models/overview. A 401 authentication_error means the
   * key is invalid or missing. The key itself is never part of the result or the error.
   */
  async verifyKey(): Promise<string> {
    if (!this.apiKey) throw new NeedsKeyError("ANTHROPIC_API_KEY");
    try {
      const page = await this.sdk().models.list({ limit: 1 });
      return `accepted; a model is visible (${page.data[0]?.id ?? "none listed"})`;
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) {
        const reason = (e.error as { error?: { message?: string } } | undefined)?.error?.message ?? "authentication_error";
        throw new Error(`rejected by Anthropic (HTTP 401 ${reason}): the key is wrong, deleted or disabled`, { cause: e });
      }
      throw e;
    }
  }

  async structured<S extends z.ZodType>(req: StructuredRequest<S>): Promise<StructuredResult<z.infer<S>>> {
    try {
      return await this.callTier(req, req.tier, false);
    } catch (err) {
      // SPEC 11.5: small and mid fall back one tier up after sustained retryable errors. Top never falls back.
      const next = fallbackTier(req.tier);
      if (next && err instanceof VendorError && err.errorClass === "retryable") {
        return this.callTier(req, next, true);
      }
      throw err;
    }
  }

  private async callTier<S extends z.ZodType>(
    req: StructuredRequest<S>,
    tier: ModelTier,
    fellBack: boolean,
  ): Promise<StructuredResult<z.infer<S>>> {
    const spec = MODEL_TIERS[tier];
    // D179: the SDK only JSON-parses; our own validation runs after the call is logged, so a paid answer is never lost.
    // A cut-off answer is not valid JSON; the stop_reason check in send() reports it as truncated instead (D182).
    const format = { ...zodOutputFormat(req.schema), parse: (content: string) => { try { return JSON.parse(content) as unknown; } catch { return UNPARSEABLE; } } };
    let raw = await this.fetchResilient(spec, req, req.user, format);
    let paid = raw.paidUsd;
    let checked = repairStructured(req.schema, raw.output);
    let corrected = false;
    // Replayed fixtures are never corrected: a stored answer that no longer validates is schema drift and must fail loudly.
    if (!checked.ok && this.rt.mode !== "replay") {
      // One corrective retry for what cannot be repaired by cutting or clamping (missing field, wrong type, too short).
      // The correction goes in the tail block, so the system prompt and input are read from the prompt cache (D203).
      const correction = `Your previous answer failed validation:\n${checked.issues.map((i) => `- ${i}`).join("\n")}\nReturn the complete answer again with these fields fixed.`;
      const second = await this.fetchResilient(spec, { ...req, userTail: [req.userTail, correction].filter(Boolean).join("\n\n") }, req.user, format);
      paid += second.paidUsd;
      raw = { ...second, usage: addUsage(raw.usage, second.usage) };
      checked = repairStructured(req.schema, raw.output);
      corrected = true;
    }
    if (!checked.ok) {
      throw new VendorError(`Structured output failed validation for ${req.agent}: ${checked.issues.join("; ")}`, "anthropic", "needs_human");
    }
    const parsed = { data: checked.data };
    const cost = paid;
    req.trace?.generation({
      name: req.agent,
      model: raw.model,
      input: { system: req.system.slice(0, 2000), user: req.user.slice(0, 4000) },
      output: parsed.data,
      usage: {
        input: raw.usage.input_tokens,
        output: raw.usage.output_tokens,
        cache_read: raw.usage.cache_read_input_tokens ?? 0,
        cache_write: raw.usage.cache_creation_input_tokens ?? 0,
      },
      costUsd: cost,
      metadata: { promptVersion: req.promptVersion, tier, fellBack, repairs: checked.repairs, corrected, webSearches: raw.usage.server_tool_use?.web_search_requests ?? 0, searchErrors: raw.searchErrors ?? [] },
    });
    return { output: parsed.data, model: raw.model, tier, costUsd: cost, usage: raw.usage, fellBack, searches: raw.searches ?? [], searchErrors: raw.searchErrors ?? [] };
  }

  /**
   * D182: one answer, asked again when its web searches were rate-limited (wait 30 s, then 90 s) or when it was cut off
   * by max_tokens (once, with double the room, up to the model's limit). Every paid attempt is logged by callVendor.
   */
  private async fetchResilient<S extends z.ZodType>(spec: ModelSpec, req: StructuredRequest<S>, user: string, format: Parameters<ClaudeAdapter["fetch"]>[3]): Promise<RawResult & { paidUsd: number }> {
    let maxTokens = req.maxTokens;
    let paidUsd = 0;
    for (let attempt = 0; ; attempt++) {
      let raw: RawResult;
      try {
        raw = await this.fetch(spec, { ...req, maxTokens }, user, format);
      } catch (err) {
        const room = Math.min(maxTokens * 2, spec.maxOutputTokens);
        if (err instanceof OutputTruncatedError && err.usage) {
          // Paid but thrown before callVendor could log it.
          const cost = costUsd(spec, err.usage);
          paidUsd += cost;
          await this.rt.ledger.write({ ...req.ctx, vendor: "anthropic", units: err.usage.input_tokens + err.usage.output_tokens, costUsd: cost, isFixture: false });
        }
        if (err instanceof OutputTruncatedError && room > maxTokens && attempt < 3) {
          maxTokens = room;
          continue;
        }
        throw err;
      }
      paidUsd += raw.cached ? 0 : costUsd(spec, raw.usage);
      const wait = SEARCH_RETRY_WAIT_MS[attempt];
      if (raw.searchErrors?.some((e) => TRANSIENT_SEARCH_ERRORS.has(e)) && wait !== undefined) {
        await (this.rt.retry?.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms))))(wait);
        continue;
      }
      return { ...raw, paidUsd };
    }
  }

  /** One logged, cached vendor call (callVendor); returns the JSON as the model wrote it, before validation. */
  private fetch<S extends z.ZodType>(spec: ModelSpec, req: StructuredRequest<S>, user: string, format: ReturnType<typeof zodOutputFormat<S>> | (Omit<ReturnType<typeof zodOutputFormat<S>>, "parse"> & { parse: (c: string) => unknown })) {
    const params = this.buildParams(spec, { ...req, user }, format as ReturnType<typeof zodOutputFormat<S>>);
    return callVendor<RawResult>(this.rt, {
      vendor: "anthropic",
      operation: `${req.agent}@${req.promptVersion}`,
      request: { ...params, output_config: { ...params.output_config, format: format.schema } },
      ctx: req.ctx,
      requiredKey: { name: "ANTHROPIC_API_KEY", value: this.apiKey },
      cacheTtlHours: LLM_CACHE_TTL_HOURS,
      markCached: (r) => ({ ...r, cached: true }),
      // Never save an answer written while web search was failing (D182).
      cacheIf: (r) => !r.searchErrors?.some((e) => TRANSIENT_SEARCH_ERRORS.has(e)),
      live: async () => {
        await this.budget?.beforeCall(req.ctx);
        const res = await this.send(params);
        return { result: res, units: res.usage.input_tokens + res.usage.output_tokens, costUsd: costUsd(spec, res.usage) };
      },
    });
  }

  private buildParams<S extends z.ZodType>(spec: ModelSpec, req: StructuredRequest<S>, format: ReturnType<typeof zodOutputFormat<S>>) {
    const tools: Anthropic.ToolUnion[] = req.maxWebSearches
      ? [{ type: spec.webSearchTool, name: "web_search", max_uses: req.maxWebSearches } as Anthropic.ToolUnion]
      : [];
    return {
      model: spec.id,
      max_tokens: Math.min(req.maxTokens, spec.maxOutputTokens),
      // Automatic prompt caching of the stable prefix.
      cache_control: { type: "ephemeral" as const },
      system: req.system,
      // The user message is always text blocks: the stable input, then any retry feedback. Top-level automatic caching
      // marks the last block; on a retry the cache walks back one block and reads everything up to the stable input.
      // https://platform.claude.com/docs/en/build-with-claude/prompt-caching (automatic caching, prefix lookback)
      messages: [
        {
          role: "user" as const,
          content: [{ type: "text" as const, text: req.user }, ...(req.userTail ? [{ type: "text" as const, text: req.userTail }] : [])],
        },
      ],
      ...(tools.length ? { tools } : {}),
      ...(spec.thinking === "adaptive" ? { thinking: { type: "adaptive" as const } } : {}),
      output_config: {
        format,
        ...(spec.thinking === "adaptive" ? { effort: req.effort ?? spec.defaultEffort ?? "high" } : {}),
      },
    };
  }

  /** Server tools can pause a long turn (stop_reason "pause_turn"); we send the paused message back unchanged. */
  static readonly MAX_PAUSE_CONTINUATIONS = 3;

  private async send(params: ReturnType<ClaudeAdapter["buildParams"]>): Promise<RawResult> {
    // https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool ("pause_turn stop reason")
    let messages: Anthropic.MessageParam[] = [...params.messages];
    let usage: Anthropic.Usage | null = null;
    const searches: SearchTrace[] = [];
    const errors: string[] = [];
    for (let attempt = 0; ; attempt++) {
      let res;
      try {
        res = await this.sdk().messages.parse({ ...params, messages } as Parameters<Anthropic["messages"]["parse"]>[0]);
      } catch (err) {
        throw toVendorError(err);
      }
      usage = usage ? addUsage(usage, res.usage) : res.usage;
      searches.push(...searchTrace((res.content ?? []) as unknown[]));
      errors.push(...searchErrors((res.content ?? []) as unknown[]));
      if (res.stop_reason === "pause_turn") {
        if (attempt >= ClaudeAdapter.MAX_PAUSE_CONTINUATIONS) {
          throw new VendorError(`Turn still paused after ${attempt} continuations.`, "anthropic", "needs_human");
        }
        messages = [...messages, { role: "assistant", content: res.content as Anthropic.ContentBlockParam[] }];
        continue;
      }
      if (res.stop_reason === "refusal") {
        throw new VendorError("Claude declined the request (refusal).", "anthropic", "needs_human");
      }
      if (res.stop_reason === "max_tokens" || res.stop_reason === "model_context_window_exceeded") {
        throw new OutputTruncatedError(res.stop_reason, usage);
      }
      if (res.parsed_output === UNPARSEABLE) {
        throw new VendorError("Structured output was not valid JSON.", "anthropic", "terminal");
      }
      if (res.parsed_output == null) {
        throw new VendorError("No structured output in response.", "anthropic", "needs_human");
      }
      return { output: res.parsed_output, usage, model: res.model, searches, searchErrors: errors };
    }
  }
}

/** Sums usage across continuation requests so cost covers every request we paid for. */
function addUsage(a: Anthropic.Usage, b: Anthropic.Usage): Anthropic.Usage {
  const n = (x: number | null | undefined) => x ?? 0;
  return {
    ...b,
    input_tokens: a.input_tokens + b.input_tokens,
    output_tokens: a.output_tokens + b.output_tokens,
    cache_creation_input_tokens: n(a.cache_creation_input_tokens) + n(b.cache_creation_input_tokens),
    cache_read_input_tokens: n(a.cache_read_input_tokens) + n(b.cache_read_input_tokens),
    server_tool_use: { ...(b.server_tool_use ?? {}), web_search_requests: n(a.server_tool_use?.web_search_requests) + n(b.server_tool_use?.web_search_requests) } as Anthropic.Usage["server_tool_use"],
  };
}

export function toVendorError(err: unknown): VendorError {
  if (err instanceof VendorError) return err;
  if (err instanceof Anthropic.APIConnectionError) {
    return new VendorError(err.message, "anthropic", "retryable");
  }
  if (err instanceof Anthropic.APIError && typeof err.status === "number") {
    const retryAfter = Number(err.headers?.get?.("retry-after"));
    return new VendorError(
      err.message,
      "anthropic",
      classifyHttpStatus(err.status),
      err.status,
      Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : undefined,
    );
  }
  // Includes AnthropicError thrown by the zod helper when the JSON does not match the schema.
  return new VendorError(err instanceof Error ? err.message : String(err), "anthropic", "needs_human");
}
