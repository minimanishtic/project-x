// Layered collection for one data need (D192 to D194).
// Tools inside one layer run together and are merged (D193). The next layer runs when the merged usable items are
// below the need's minimum: that covers both a failed or empty layer (fallback) and a thin one (top-up, D194).
// When every layer is empty the result says what was searched; nothing is invented to fill the gap.
import { createHash } from "node:crypto";
import type { CollectorId, EvidenceItem, NeedAttempt, NeedResult } from "@app/schemas";

export interface ToolOutcome {
  items: EvidenceItem[];
  /** Items the tool returned before code filters. */
  returned: number;
  costUsd: number;
  skipped?: string;
}

export interface ToolCall {
  tool: string;
  run: () => Promise<ToolOutcome>;
}

export interface NeedSpec {
  need: string;
  collector: CollectorId;
  /** Usable items wanted before stopping (D194). 1 for needs that either return the item or not. */
  minimum: number;
  /** Layers in order; each layer is a list of tools run together. Built lazily so a layer can use earlier results. */
  layers: ((sofar: EvidenceItem[]) => ToolCall[])[];
  /** Code filter for usable items (date window, right company, enough text). Defaults to all. */
  usable?: (item: EvidenceItem) => boolean;
  /** Upper bound on kept items. */
  keep?: number;
}

/** Same URL (ignoring tracking parameters, hash and trailing slash), plus the same opening text for non-pages, is a duplicate. */
export function dedupeKey(it: EvidenceItem): string {
  // Tracking parameters are dropped; others are kept because they identify the item (?id= on Hacker News and ad libraries).
  const [base, query = ""] = it.url.replace(/^https?:\/\/(www\.)?/, "").split("#")[0]!.split("?");
  const kept = query.split("&").filter((kv) => kv && !/^(utm_[a-z]+|ref|rcm|trk|fbclid|gclid)=/i.test(kv)).sort().join("&");
  const url = `${base!.replace(/\/+$/, "").toLowerCase()}${kept ? `?${kept}` : ""}`;
  const text = it.text.toLowerCase().replace(/\s+/g, " ").trim().slice(0, 160);
  return createHash("sha256").update(it.kind === "page" || it.kind === "snapshot" ? url : `${url}|${text}`).digest("hex").slice(0, 24);
}

export function mergeItems(a: EvidenceItem[], b: EvidenceItem[]): EvidenceItem[] {
  const seen = new Set(a.map(dedupeKey));
  const out = [...a];
  for (const it of b) {
    const k = dedupeKey(it);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(it);
  }
  return out;
}

export async function runNeed(spec: NeedSpec): Promise<NeedResult> {
  const usable = spec.usable ?? (() => true);
  let items: EvidenceItem[] = [];
  const attempts: NeedAttempt[] = [];
  const searched: string[] = [];
  let returnedAll = 0;
  let newestRejected: string | null = null;
  for (const [n, build] of spec.layers.entries()) {
    const tools = build(items);
    if (tools.length === 0) continue;
    const settled = await Promise.allSettled(tools.map((t) => t.run()));
    settled.forEach((s, i) => {
      const tool = tools[i]!.tool;
      searched.push(tool);
      if (s.status === "rejected") {
        const msg = s.reason instanceof Error ? s.reason.message : String(s.reason);
        attempts.push({ tool, layer: n + 1, status: "failed", usable: 0, returned: 0, cost_usd: 0, error: msg.slice(0, 300) });
        return;
      }
      const o = s.value;
      if (o.skipped) {
        attempts.push({ tool, layer: n + 1, status: "skipped", usable: 0, returned: 0, cost_usd: 0, error: o.skipped });
        return;
      }
      const good = o.items.filter(usable);
      returnedAll += o.returned;
      for (const it of o.items) if (it.observed_at && !good.includes(it) && (!newestRejected || it.observed_at > newestRejected)) newestRejected = it.observed_at;
      attempts.push({
        tool,
        layer: n + 1,
        status: o.returned === 0 ? "empty" : good.length === 0 ? "thin" : "ok",
        usable: good.length,
        returned: o.returned,
        cost_usd: o.costUsd,
        error: null,
      });
      items = mergeItems(items, good);
    });
    if (items.length >= spec.minimum) break;
  }
  if (spec.keep) items = items.slice(0, spec.keep);
  return {
    need: spec.need,
    collector: spec.collector,
    minimum: spec.minimum,
    items,
    attempts,
    // "Returned but none usable" is a finding in itself (Gong's X account: newest post 2024-09-19, 2026-10-29 run).
    absence:
      items.length === 0
        ? `searched ${[...new Set(searched)].join(", ") || "no tool (identifier not found)"}: ${returnedAll === 0 ? "nothing found" : `${returnedAll} returned, none usable${newestRejected ? `; newest dated ${newestRejected}` : ""}`}`
        : null,
  };
}
