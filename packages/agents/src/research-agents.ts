// Research reading and synthesis (D187 to D194). Tools collect and code filters; these agents only read and judge.
//   A14 Evidence Reader: one collector's items in, dated claims out. Claims point at an item index; code copies the URL.
//   A15 Symptom Lister: all claims in, up to 5 visible symptoms out (KB §Q6), each with searches that would confirm it.
//   A16 Pick and Confirm: symptoms, claims and the candidate's wins in; 1 to 3 problems out, held to the evidence bar.
//   A17 URL Finder: Claude web search used only to find URLs (D192); the tools fetch them.
import { z } from "zod";
import { extractNumbers } from "@app/core";
import { Brief, CollectorId, EvidenceItem, ReadClaim, Symptom, type Claim } from "@app/schemas";
import { A7Output, checkProblems } from "./a7-problem-finder";
import { quoted, type AgentDef } from "./framework";
import type { ProfileSummary } from "./profile-summary";
import { quoteParts, quotedPassages, wordsOnly } from "./quotes";

// ---------- A14 ----------

export const A14Input = z.object({
  company: z.object({ name: z.string(), domain: z.string() }),
  collector: CollectorId,
  as_of: z.string(),
  items: z.array(EvidenceItem),
  /** Index of items[0] in the collector's full list (inputs are split into chunks). */
  offset: z.number().int().default(0),
  absences: z.array(z.string()).default([]),
  /** Overrides the collector focus (targeted confirmation searches). */
  focus: z.string().nullable().default(null),
});
export type A14Input = z.infer<typeof A14Input>;

export const A14Output = z.object({ claims: z.array(ReadClaim) });
export type A14Output = z.infer<typeof A14Output>;

const COLLECTOR_FOCUS: Record<CollectorId, string> = {
  company_says: "what the company says about itself: positioning, audience, category words, packaging, proof, and how this changed (archived pages); what its ads push and to whom",
  invests_and_sells: "where the company invests and who it sells to: hiring by function and seniority, filings, funding, launches, leadership changes, partnerships, comparison pages",
  buyers_say: "what buyers say: recurring complaints and praise, the words buyers use, alternatives they name or switched from, segment and role of the reviewer",
  people: "what the company's own people say publicly about the problems they are solving, priorities and launches",
};

export function renderItems(items: EvidenceItem[], offset: number): string {
  return items
    .map((it, i) => {
      const meta = Object.entries(it.meta)
        .filter(([, v]) => v !== null && v !== "")
        .map(([k, v]) => `${k}=${String(v)}`)
        .join("; ");
      return `[${offset + i}] ${it.kind} | ${it.tool} | date ${it.observed_at ?? "unknown"} | fetched ${it.fetched_at} | ${it.url}${meta ? ` | ${meta}` : ""}\n${it.title ? `${it.title}\n` : ""}${it.text}`;
    })
    .join("\n\n---\n\n");
}

export const A14EvidenceReader: AgentDef<A14Input, A14Output> = {
  id: "A14",
  name: "Evidence Reader",
  promptVersion: "a14-v2",
  tier: "mid",
  input: A14Input,
  output: A14Output,
  budget: { maxOutputTokens: 12_000, maxUserChars: 110_000 },
  system: (i, engine) => `You read items that research tools collected about one company for a ${engine.function.toUpperCase()} job seeker and turn them into short factual claims.

Focus for this batch: ${i.focus ?? COLLECTOR_FOCUS[i.collector]}.

Rules:
- ${engine.research_rules.map((r) => r.text).join("\n- ")}
- Each claim is one fact from one item, in plain words, with the item's number in "item". Never combine items in one claim.
- Say what the item shows, not what it means. Quote buyer and company wording where the exact words matter (category names, complaints, promises).
- Quotation marks, double or single, mean the item's exact words. Copy them letter for letter and mark a cut with "...". Never put your own summary, a corrected or translated version, a table you describe, or words from another item in quotation marks. Code compares every quoted passage with the item and drops the claim when it differs.
- Every number and date in a claim must be written in that item. Do not count, add up or estimate, and do not bring in a figure from another item to compare. Code drops a claim with a number its item does not have.
- Reviews, Reddit threads and single posts: state them as "a G2 reviewer (role, company size) said ..." so the reader can weigh them; never generalise one into a trend.
- observed_at: leave null when the item header has a date. When the header says "date unknown", give the publication or event date written in the item text (YYYY-MM-DD), or null if there is none; current pages with no date are dated by code with the fetch date.
- Skip items that are about a different company with a similar name, are boilerplate (navigation, cookie text, legal), or say nothing about positioning, buyers, investment or problems.
- Sections: overview, product, customers_market, recent_moves, product_signals (complaints, reviews, onboarding friction, pricing and packaging changes, changelog themes), hiring, risks.
- Do not pad. Up to 40 claims for this batch.`,
  user: (i) =>
    [
      `Company: ${i.company.name} (${i.company.domain}). Today: ${i.as_of}. Items ${i.offset} to ${i.offset + i.items.length - 1}.`,
      i.absences.length ? `Searched with nothing found (record nothing for these; they are listed for context):\n- ${i.absences.join("\n- ")}` : "",
      quoted("collected_items", renderItems(i.items, i.offset)),
    ]
      .filter(Boolean)
      .join("\n\n"),
  check: (i, o) => o.claims.filter((c) => c.item < i.offset || c.item >= i.offset + i.items.length).map((c) => `claim "${c.text.slice(0, 60)}" points at item ${c.item}, which is not in this batch`),
};

/** Splits items into batches that fit A14's input budget. */
export function batchItems(items: EvidenceItem[], maxChars = 95_000): { offset: number; items: EvidenceItem[] }[] {
  const out: { offset: number; items: EvidenceItem[] }[] = [];
  let cur: EvidenceItem[] = [];
  let size = 0;
  let offset = 0;
  items.forEach((it, idx) => {
    const len = it.text.length + 300;
    if (cur.length && size + len > maxChars) {
      out.push({ offset, items: cur });
      cur = [];
      size = 0;
      offset = idx;
    }
    cur.push(it);
    size += len;
  });
  if (cur.length) out.push({ offset, items: cur });
  return out;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/**
 * Audit A2: why a claim says more than its source item, or null when it does not. Plain code, no model.
 * - Every passage in quotation marks, double or single, must be in the item word for word (a cut marked "..." or "[...]" splits it into parts
 *   that must each be there). The item's link counts as part of the item.
 * - A date written as YYYY-MM-DD or YYYY-MM must be one of the item's dates, or the item must carry that year, month
 *   (by name or number) and day.
 * - Every other number must be a number in the item's title, text, extras, link or dates, with the same unit.
 * `ignore` lists text that is not a number although it carries a digit, such as a company named "6sense".
 * Tuned on three saved research runs (2026-10-29): what it still drops there is altered quotes, figures the item does
 * not have, and claims that mix in another item.
 */
export function unsupportedByItem(claimText: string, it: EvidenceItem, ignore: string[] = []): string | null {
  const extras = Object.values(it.meta).filter((v) => v !== null).map(String);
  const raw = [it.title ?? "", it.text, ...extras, it.url, it.observed_at ?? "", it.fetched_at].join(" \n ");
  const said = wordsOnly(raw);
  for (const q of quotedPassages(claimText)) {
    if (quoteParts(q).some((p) => !said.includes(p))) return `the quote "${q}" is not in the source item`;
  }

  // Numbers the item has: as written with their unit, and every run of digits on its own ("SOC2" also gives 2).
  const known = new Set([...extractNumbers(raw), ...(raw.match(/\d+(?:,\d{3})*(?:\.\d+)?/g) ?? []).map((d) => d.replace(/,/g, ""))].map((n) => n.replace(/^0+(?=\d)/, "")));
  // Links are not figures; the scale of a rating ("3/5", "3 out of 5") is not in a review's text.
  let text = claimText.replace(/(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)+\/\S*/gi, " ");
  for (const name of ignore) if (name) text = text.replaceAll(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), " ");
  text = text.replace(/(\d)\s*(?:\/|out of)\s*(?:5|10)(?![\d.,]*\d)/gi, "$1");

  for (const m of text.matchAll(/(?<![\d-])(\d{4})-(0[1-9]|1[0-2])(?:-(\d{2}))?(?![\d-])/g)) {
    const [iso, year, month, day] = m as unknown as [string, string, string, string | undefined];
    const monthName = MONTHS[Number(month) - 1]!;
    const worded = known.has(year) && (!day || known.has(String(Number(day)))) && (new RegExp(`\\b${monthName}`, "i").test(raw) || known.has(String(Number(month))));
    if (!raw.includes(iso) && !worded) return `the date ${iso} is not in the source item`;
  }
  text = text.replace(/(?<![\d-])\d{4}-(?:0[1-9]|1[0-2])(?:-\d{2})?(?![\d-])/g, " ");

  for (const n of extractNumbers(text)) {
    const bare = n.match(/^[\d.]+/)?.[0] ?? n;
    const unit = n.slice(bare.length);
    const plain = bare.replace(/^0+(?=\d)/, "");
    if (known.has(n) || known.has(`${plain}${unit}`)) continue;
    // An ordinal ("10th") or a year followed by an unrelated word ("2025 year-in-review") is the bare number.
    if ((/^(st|nd|rd|th)$/.test(unit) || (/^(19|20)\d{2}$/.test(plain) && unit !== "")) && known.has(plain)) continue;
    return `the number ${n} is not in the source item`;
  }
  return null;
}

export interface ClaimsFromItems {
  claims: (Claim & { kind: string; tool: string; need: string; date_source: string })[];
  /** Claims left out: no item, no date, or not supported by the item. */
  dropped: number;
  /** The claims left out because the item does not say them (audit A2), with the reason, for the run's records. */
  unsupported: { item: number; text: string; reason: string }[];
}

/**
 * Turns read claims into brief claims. URL and date come from the item (code), so neither can be invented, and a claim
 * whose quotes or numbers are not in its item is dropped (audit A2): the brief's own quote check compares with these
 * claims, so this is where a misquote by the reader is stopped.
 */
export function claimsFromItems(read: ReadClaim[], items: EvidenceItem[], now: Date, startId = 1, opts: { ignore?: string[] } = {}): ClaimsFromItems {
  const claims: ClaimsFromItems["claims"] = [];
  const unsupported: ClaimsFromItems["unsupported"] = [];
  let dropped = 0;
  for (const c of read) {
    const it = items[c.item];
    if (!it) {
      dropped++;
      continue;
    }
    const reason = unsupportedByItem(c.text, it, opts.ignore);
    if (reason) {
      dropped++;
      unsupported.push({ item: c.item, text: c.text, reason });
      continue;
    }
    // Item date first; then a date the reader found in the text; then, for current pages only, the fetch date.
    const fromText = c.observed_at && !Number.isNaN(Date.parse(c.observed_at)) && Date.parse(c.observed_at) <= now.getTime() + 86_400_000 ? c.observed_at.slice(0, 10) : null;
    const current = it.kind === "page" || it.kind === "job" || it.kind === "ad";
    const observed = it.observed_at ?? fromText ?? (current ? it.fetched_at : null);
    if (!observed) {
      dropped++;
      continue;
    }
    claims.push({
      id: `c${startId + claims.length}`,
      section: c.section,
      text: c.text,
      source_url: it.url,
      observed_at: observed,
      source_title: it.title,
      kind: it.kind,
      tool: it.tool,
      need: it.need,
      date_source: it.observed_at ? "source" : fromText ? "text" : "fetched",
    });
  }
  return { claims, dropped, unsupported };
}

export function briefFromClaims(domain: string, claims: Claim[], dropped: number, now: Date): Brief {
  return Brief.parse({
    company_domain: domain,
    company_tier: "unclear",
    verdict: "unverified",
    verdict_summary: "Collected by research tools and read by the evidence reader; no verdict at this step.",
    claims: claims.map(({ id, section, text, source_url, observed_at, source_title }) => ({ id, section, text, source_url, observed_at, source_title })),
    limited_sources: claims.length < 6,
    dropped_claims: dropped,
    generated_at: now.toISOString(),
  });
}

// ---------- A15 ----------

export const ClaimWithType = z.object({ id: z.string(), section: z.string(), text: z.string(), observed_at: z.string(), source_type: z.string(), source_url: z.string() });

export const A15Input = z.object({
  company: z.object({ name: z.string(), domain: z.string() }),
  as_of: z.string(),
  claims: z.array(ClaimWithType),
  absences: z.array(z.string()).default([]),
});
export type A15Input = z.infer<typeof A15Input>;
export const A15Output = z.object({ symptoms: z.array(Symptom).max(5) });
export type A15Output = z.infer<typeof A15Output>;

export const A15SymptomLister: AgentDef<A15Input, A15Output> = {
  id: "A15",
  name: "Symptom Lister",
  promptVersion: "a15-v1",
  tier: "mid",
  input: A15Input,
  output: A15Output,
  budget: { maxOutputTokens: 5000, maxUserChars: 90_000 },
  system: (_i, engine) => `You read every claim collected about one company and list up to 5 visible ${engine.function.toUpperCase()} symptoms: things an outsider can see that suggest a problem the company's ${engine.function.toUpperCase()} team is likely working on.

${engine.problem_playbook.guidance.map((g) => `- ${g.text}`).join("\n")}

Evidence levels:
- observed: one first-hand source (the company's own page, filing, posting or ad) shows it directly.
- inferred: at least 2 different source types (company voice, customer voice, third party) point the same way.
- assumed: a pattern you expect but cannot show; say so.
For each symptom: one plain sentence, the claim ids behind it, the distinct source types, the evidence level, one innocent
alternative explanation, and up to 3 web searches that would confirm or refute it (specific: names, product terms, years).
A "searched: nothing found" line can itself be a symptom (absent from channels buyers check), but only as inferred with another source type.
Rank the symptoms by strength of evidence. Use only the claim ids given.`,
  user: (i) =>
    [
      `Company: ${i.company.name} (${i.company.domain}). Today: ${i.as_of}.`,
      i.absences.length ? `Searched with nothing found:\n- ${i.absences.join("\n- ")}` : "",
      quoted("claims", JSON.stringify(i.claims)),
    ]
      .filter(Boolean)
      .join("\n\n"),
  check: (i, o) => {
    const ids = new Set(i.claims.map((c) => c.id));
    const errors: string[] = [];
    o.symptoms.forEach((s, n) => {
      const unknown = s.claim_ids.filter((id) => !ids.has(id));
      if (unknown.length) errors.push(`symptom ${n + 1} cites unknown claims ${unknown.join(", ")}`);
      if (s.evidence_level === "inferred") {
        const types = new Set(s.claim_ids.map((id) => i.claims.find((c) => c.id === id)?.source_type).filter(Boolean));
        if (types.size < 2) errors.push(`symptom ${n + 1} is marked inferred but its claims come from one source type; mark it assumed or add a second source type`);
      }
    });
    return errors;
  },
};

// ---------- A16 ----------

export const A16Input = z.object({
  company: z.object({ name: z.string(), domain: z.string() }),
  symptoms: z.array(Symptom),
  brief: Brief,
  claim_types: z.record(z.string(), z.string()),
  profile: z.custom<ProfileSummary>(),
});
export type A16Input = z.infer<typeof A16Input>;

export const A16PickAndConfirm: AgentDef<A16Input, z.infer<typeof A7Output>> = {
  id: "A16",
  name: "Pick and Confirm",
  promptVersion: "a16-v1",
  tier: "mid",
  input: A16Input,
  output: A7Output,
  budget: { maxOutputTokens: 4000, maxUserChars: 100_000 },
  system: (_i, engine) => `You choose 1 to 3 problems for one company where the candidate has solved something similar, from symptoms already listed and the claims behind them (including claims added by targeted searches). Fewer, well-evidenced problems beat three weak ones. The first problem is the one the brief will be built on: pick the one where the evidence is strongest and the candidate's win fits best.

A problem is credible only if: ${engine.problem_playbook.credible_if.join("; ")}.
${engine.problem_playbook.guidance.map((g) => `- ${g.text}`).join("\n")}
For each problem: a plain one-sentence statement framed as a hypothesis, the ids of at least 2 claims from different
sources (prefer different source types), the id of the candidate's matching win, and in why_credible: the evidence level,
the confidence term, and the innocent alternative.
Use only claim ids and win ids given to you. If no symptom meets the bar, return no problems, set
insufficient_public_evidence to true, and say in missing_evidence what public evidence would be needed.`,
  user: (i) =>
    [
      `Company: ${i.company.name} (${i.company.domain}).`,
      `Candidate wins: ${JSON.stringify(i.profile.top_wins)}`,
      `Symptoms: ${JSON.stringify(i.symptoms)}`,
      quoted("claims", JSON.stringify(i.brief.claims.map((c) => ({ ...c, source_type: i.claim_types[c.id] ?? "unknown" })))),
    ].join("\n\n"),
  check: (i, o) => checkProblems({ brief: i.brief, profile: i.profile }, o),
};

// ---------- A17 ----------

export const A17Input = z.object({ company: z.object({ name: z.string(), domain: z.string() }), as_of: z.string(), queries: z.array(z.string()).min(1) });
export type A17Input = z.infer<typeof A17Input>;
export const A17Output = z.object({ results: z.array(z.object({ query: z.string(), url: z.string(), title: z.string().nullable() })) });
export type A17Output = z.infer<typeof A17Output>;

export const A17UrlFinder: AgentDef<A17Input, A17Output> = {
  id: "A17",
  name: "URL Finder",
  promptVersion: "a17-v1",
  tier: "mid",
  input: A17Input,
  output: A17Output,
  budget: { maxOutputTokens: 3000, maxUserChars: 4000, maxSearches: 8 },
  system: () => `You run web searches and return the URLs of the most relevant results. You do not summarise or judge them; other tools will read the pages.
Return up to 5 results per query, each with the exact URL from the search results. Skip results about a different company with a similar name.`,
  user: (i) => `Company: ${i.company.name} (${i.company.domain}). Today: ${i.as_of}.\nQueries:\n- ${i.queries.join("\n- ")}`,
};
