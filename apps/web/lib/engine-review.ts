// Founder review checklist for engine items still marked DRAFT (D149). Blocking items are the ones the released-engine
// schema refuses while draft (packages/schemas EngineConfig); the rest are values no source gives (engines/pmm/GAPS.md)
// and the D147 additions. A tick here records the review only: engine.yaml is changed by hand afterwards (draft: false).
import { createHash } from "node:crypto";
import { RELEASABLE_FUNCTIONS } from "@app/core/config";
import { loadBundledEngine, type LoadedEngine } from "@app/engines";
import type { Db } from "@app/integrations/db";
import type { EngineFunction } from "@app/schemas";
import { must } from "@app/integrations/db";

export const REVIEW_STATUSES = ["open", "approved", "needs_change"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export interface ReviewItem {
  key: string;
  group: string;
  title: string;
  lines: string[];
  source?: string;
  /** True for the parts the release check covers (a released engine may not keep any of them as DRAFT). */
  blocking: boolean;
  draft: boolean;
  hash: string;
}

export interface ReviewRow {
  item_key: string;
  status: ReviewStatus;
  note: string;
  content_hash: string;
  engine_version: string;
  reviewed_at: string;
}

const hash = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex").slice(0, 16);
const short = (t: string) => hash(t).slice(0, 8);

function item(group: string, key: string, title: string, lines: string[], content: unknown, o: { source?: string; draft?: boolean; blocking: boolean }): ReviewItem {
  return { key, group, title, lines, source: o.source, blocking: o.blocking, draft: o.draft ?? true, hash: hash(content) };
}

/**
 * Every item on the founder's checklist, in order, including ones already marked reviewed in engine.yaml (they stay
 * visible with their verdict). Keys stay stable when wording changes; the hash changes with the content.
 */
export function reviewItems(e: LoadedEngine): ReviewItem[] {
  const c = e.config;
  const out: ReviewItem[] = [];
  const strip = <T extends { draft?: boolean; source?: string }>(x: T) => {
    const { draft: _d, source: _s, ...rest } = x;
    return rest;
  };

  for (const x of c.selection_rubric.criteria) {
    out.push(item("Company scoring criteria", `criterion:${x.id}`, x.id, [x.description, `Weight ${x.weight}, judged by ${x.judge === "llm" ? "the model" : "code"}.`, ...x.guidance.map((g) => `Guidance: ${g}`)], strip(x), { source: x.source, blocking: true, draft: x.draft }));
  }
  for (const x of c.signals) {
    out.push(item("Hiring signals", `signal:${x.type}`, x.type, [x.description, `Window ${x.window_days} days, weight ${x.weight}, counts ${x.polarity === "negative" ? "against" : "for"} the company.`], strip(x), { source: x.source, blocking: true, draft: x.draft }));
  }
  for (const x of c.stakeholder_map) {
    const stages = x.stages.length ? x.stages.join(", ") : "every stage";
    out.push(item("Who to contact", `stakeholder:${x.title}|${x.stages.join(",")}`, x.title, [`Stages: ${stages}. Priority ${x.priority}. Lanes: ${x.lanes.length ? x.lanes.join(", ") : "any"}. Role: ${x.role}.`], strip(x), { source: x.source, blocking: true, draft: x.draft }));
  }
  for (const x of c.outreach_angles) {
    out.push(item("Outreach approaches", `angle:${x.id}`, x.id, [x.description, `Template (${x.file}):`, e.templates[x.id] ?? ""], { ...strip(x), template: e.templates[x.id] }, { source: x.source, blocking: true, draft: x.draft }));
  }
  for (const x of c.critic_rules.rules) {
    out.push(item("Email checks", `critic:${short(x.text)}`, x.text, [], x.text, { source: x.source, blocking: true, draft: x.draft }));
  }

  // Not counted by the release check: values no source gives (GAPS.md) and the D147 additions.
  const other = "Open values (do not block release)";
  out.push(item(other, "open:role_weights", "Role-matching criteria weights (G2)", c.role_rubric.criteria.map((x) => `${x.id}: ${x.weight}. ${x.description}`), c.role_rubric.criteria.map((x) => [x.id, x.weight]), { blocking: false }));
  out.push(item(other, "open:selection_thresholds", "Company score cut-offs (G3)", [`Approve at ${c.selection_rubric.thresholds.approve}, review at ${c.selection_rubric.thresholds.review}, escalation band ${c.selection_rubric.escalation_band}.`, c.selection_rubric.thresholds.method], [c.selection_rubric.thresholds, c.selection_rubric.escalation_band], { blocking: false }));
  out.push(item(other, "open:role_thresholds", "Role score cut-offs (G3)", [`Approve at ${c.role_rubric.thresholds.approve}, review at ${c.role_rubric.thresholds.review}.`, c.role_rubric.thresholds.method], c.role_rubric.thresholds, { blocking: false }));
  out.push(item(other, "open:follow_up_spacing", "Follow-up spacing (G6)", [`Follow-up 1 after ${c.outreach_timing.follow_up_1_business_days} business days, follow-up 2 after ${c.outreach_timing.follow_up_2_business_days}.`, "The count (2) is decided (D112); the spacing sits inside the research's 'about 4 to 7 days'."], c.outreach_timing, { source: c.outreach_timing.source, blocking: false }));
  out.push(item(other, "open:follow_up_length", "Follow-up length (G6)", [`Follow-ups are capped at ${c.critic_rules.max_words_follow_up} words, reusing the first-email cap. No source gives a follow-up length.`], c.critic_rules.max_words_follow_up, { blocking: false }));
  out.push(item(other, "open:cv_format", "CV format rules (G8)", [c.cv_rules.format.length ? c.cv_rules.format.map((f) => f.text).join(" ") : "None. No source gives CV format guidance for PMM roles."], c.cv_rules.format, { blocking: false }));
  out.push(item(other, "open:industries", "B2B SaaS sub-industries to target or avoid (G12)", [c.prefilter.default_excluded_industries.length ? `Excluded: ${c.prefilter.default_excluded_industries.join(", ")}.` : "None. No source lists sub-industries to target or avoid."], c.prefilter.default_excluded_industries, { blocking: false }));

  const d147 = "Added from the Courageous Careers guide (D147)";
  for (const x of c.assignment_critic_rules.filter((x) => x.source?.includes("Courageous Careers"))) {
    out.push(item(d147, `assignment_rule:${short(x.text)}`, "Brief check: the customer's own words", [x.text], x.text, { source: x.source, blocking: false }));
  }
  for (const x of c.core_competencies) {
    out.push(item(d147, `competency:${x.id}`, `Core skill: ${x.label}`, [`CV words that count as evidence: ${x.cv_terms.join(", ")}.`, `Sample assets: ${x.asset_examples.join("; ")}.`], strip(x), { source: x.source, blocking: false }));
  }
  return out;
}

export async function loadReviews(db: Db, fn: string): Promise<Map<string, ReviewRow>> {
  const { data, error } = await db.from("engine_reviews").select("item_key, status, note, content_hash, engine_version, reviewed_at").eq("function", fn);
  if (error) throw new Error(`read engine_reviews: ${error.message}`);
  return new Map((data ?? []).map((r) => [r.item_key, r as ReviewRow]));
}

/** Records the founder's verdict on one item, with the content it was given on. */
export async function setReview(db: Db, adminId: string, fn: string, key: string, status: string, note: string, e?: LoadedEngine): Promise<{ ok: true } | { error: string }> {
  if (!(RELEASABLE_FUNCTIONS as readonly string[]).includes(fn)) return { error: `The ${fn} engine is not under review (D143).` };
  if (!(REVIEW_STATUSES as readonly string[]).includes(status)) return { error: `Unknown status ${status}.` };
  const engine = e ?? loadBundledEngine(fn as EngineFunction);
  const it = reviewItems(engine).find((x) => x.key === key);
  if (!it) return { error: "That item is no longer in the engine. Reload the page." };
  const trimmed = note.trim();
  if (status === "needs_change" && !trimmed) return { error: "Add a note saying what should change." };
  const row = { function: fn, item_key: key, status, note: trimmed, content_hash: it.hash, engine_version: engine.config.version, reviewed_by: adminId, reviewed_at: new Date().toISOString() };
  const { error } = await db.from("engine_reviews").upsert(row, { onConflict: "function,item_key" });
  if (error) throw new Error(`write engine_reviews: ${error.message}`);
  must(await db.from("audit_log").insert({ actor_id: adminId, action: "engine.review", entity: "engine_reviews", entity_id: `${fn}:${key}`, after_json: { status, note: trimmed, engine_version: engine.config.version } }), "audit_log insert");
  return { ok: true };
}
