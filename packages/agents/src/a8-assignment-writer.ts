// A8 Assignment Writer (SPEC 9.2): proof of work from a template. Top tier, never falls back down (SPEC 11.5).
// Two layouts (D113): one_page (8 slots, 450 words; product and bd) and kb_brief (KB §Q8 brief of 800-1,000 words
// plus a short note, template picked by level; pmm). The engine's `assignment` setting chooses; absent = one_page.
import { z } from "zod";
import { extractNumbers } from "@app/core";
import {
  ASSIGNMENT_LAYOUTS, AssignmentBody, AssignmentSlots, BRIEF_HEADED_SECTIONS, Brief, BriefHeadings, BriefHypothesis, BriefSections, ProblemCandidate, Symptom, countWords, sectionWords,
  type AssignmentSettings, type BriefCheck, type CanonicalCv, type EngineConfig, type Seniority,
} from "@app/schemas";
import { quoted, type AgentDef } from "./framework";
import { quotedPassages, wordsOnly } from "./quotes";

export const ASSIGNMENT_MAX_WORDS = 450; // one page
export const NEXT_90_DAYS_MAX_WORDS = 100; // KB §Q8 optional 30/60/90 (D186)

/** The engine's assignment setting, or the one-page default every engine had before D113. */
export function assignmentSettings(engine: EngineConfig): AssignmentSettings {
  return engine.assignment ?? { layout: "one_page", max_words: ASSIGNMENT_MAX_WORDS, selection: "rotation", loom: "none", draft: true };
}

export const A8Input = z.object({
  company_name: z.string(),
  template_id: z.string(),
  template: z.string(),
  problem: ProblemCandidate,
  brief: Brief,
  matching_win: z.object({ id: z.string(), text: z.string() }),
  /** The candidate's clearest core skill from CV evidence (D147); null or absent: no steer. */
  strength: z.object({ id: z.string(), label: z.string(), asset_examples: z.array(z.string()) }).nullable().optional(),
  /**
   * Research synthesis from the tool collectors (D195): symptoms with innocent alternatives, a label per claim saying
   * what kind of source it is and how far it can carry, and what was searched with nothing found. Absent on the old path.
   */
  research: z
    .object({
      symptoms: z.array(Symptom),
      claim_labels: z.record(z.string(), z.string()),
      absences: z.array(z.string()),
    })
    .nullable()
    .optional(),
});
export type A8Input = z.infer<typeof A8Input>;

/**
 * The candidate's clearest core skill (D147): for each engine competency, count the CV bullets that contain one of its
 * cv_terms (whole words, any case). The top count wins; no evidence or a tie at the top gives null, so the writer is never
 * steered on a guess.
 */
export function strongestCompetency(engine: EngineConfig, cv: Pick<CanonicalCv, "roles">): NonNullable<A8Input["strength"]> | null {
  const bullets = cv.roles.flatMap((r) => r.bullets.map((b) => b.text.toLowerCase()));
  const escape = (t: string) => t.toLowerCase().replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
  const scored = engine.core_competencies.map((c) => {
    const re = new RegExp(`(^|[^a-z0-9])(${c.cv_terms.map(escape).join("|")})($|[^a-z0-9])`);
    return { c, n: bullets.filter((b) => re.test(b)).length };
  });
  const top = Math.max(0, ...scored.map((s) => s.n));
  const leaders = scored.filter((s) => s.n === top);
  if (top === 0 || leaders.length !== 1) return null;
  const { id, label, asset_examples } = leaders[0]!.c;
  return { id, label, asset_examples };
}
/** The checklist items for one template (D185): items with no templates apply to every brief. Writer and critic both use this. */
export function briefChecklist(engine: EngineConfig, templateId: string | null | undefined): BriefCheck[] {
  return engine.assignment_critic_rules.filter((x) => !x.templates.length || (templateId != null && x.templates.includes(templateId)));
}

/** The template's own guidance for its level or lane: its leading comments, without the section markers. */
export function templateGuidance(template: string): string {
  const head = template.split(/^# /m)[0] ?? "";
  return [...head.matchAll(/<!--([\s\S]*?)-->/g)].map((m) => m[1]!.replace(/\s+/g, " ").trim()).join(" ");
}

export const A8Output = z.object({ slots: AssignmentSlots, citation_claim_ids: z.array(z.string()).min(1) });
export type A8Output = z.infer<typeof A8Output>;

export const A8BriefOutput = z.object({
  sections: BriefSections,
  headings: BriefHeadings,
  hypotheses: z.array(BriefHypothesis).min(1).max(3),
  note: z.string(),
  citation_claim_ids: z.array(z.string()).min(1),
});
export type A8BriefOutput = z.infer<typeof A8BriefOutput>;

/** Evidence for the chosen problem first, then claims behind the listed symptoms, then the rest (research path only). */
export function orderClaims(i: A8Input): A8Input["brief"]["claims"] {
  if (!i.research) return i.brief.claims;
  const rank = new Map<string, number>();
  i.problem.evidence_claim_ids.forEach((id) => rank.set(id, 0));
  i.research.symptoms.forEach((sym, n) => sym.claim_ids.forEach((id) => !rank.has(id) && rank.set(id, 1 + n)));
  return [...i.brief.claims].sort((a, b) => (rank.get(a.id) ?? 99) - (rank.get(b.id) ?? 99));
}

const userPrompt = (i: A8Input) => {
  const labels = i.research?.claim_labels ?? {};
  const claims = orderClaims(i).map((c) => (labels[c.id] ? { ...c, evidence: labels[c.id] } : c));
  return [
    `Company: ${i.company_name}. Template (${i.template_id}):\n${i.template}`,
    `Problem: ${JSON.stringify(i.problem)}`,
    `Candidate win (${i.matching_win.id}): ${i.matching_win.text}`,
    ...(i.strength ? [`Candidate's clearest core skill (from CV evidence): ${i.strength.label}. For the sample asset, among assets that close the gap, prefer one of: ${i.strength.asset_examples.join("; ")}.`] : []),
    ...(i.research
      ? [
          `Research synthesis. Symptoms seen from outside, strongest first, each with its innocent alternative: ${JSON.stringify(i.research.symptoms.map((x) => ({ statement: x.statement, evidence_level: x.evidence_level, claim_ids: x.claim_ids, innocent_alternative: x.innocent_alternative })))}`,
          i.research.absences.length ? `Searched with nothing found (an absence can be a finding): ${i.research.absences.join("; ")}` : "",
        ].filter(Boolean)
      : []),
    quoted("brief_claims", JSON.stringify(claims)),
  ].join("\n\n");
};

export const A8AssignmentWriter: AgentDef<A8Input, A8Output> = {
  id: "A8",
  name: "Assignment Writer",
  promptVersion: "a8-v1",
  tier: "top",
  effort: "high",
  input: A8Input,
  output: A8Output,
  budget: { maxOutputTokens: 6000, maxUserChars: 60_000 },
  system: () => `You write a one-page piece of work a candidate sends to a company: a specific problem they have and what the
candidate would do about it. Fill the template slots. Plain, direct sentences. No hype words. No em dashes.

Rules:
- problem_statement and why_it_matters use only facts from the cited claims.
- Three moves, most important first, each concrete enough to start next week.
- matching_win describes the candidate's past win using only facts in that win's text. Never change or add a number.
- opening_question is one genuine question for the reader about the problem.
- Whole page under ${ASSIGNMENT_MAX_WORDS} words. List the claim ids you relied on in citation_claim_ids.`,
  user: userPrompt,
  check: (i, o) => checkAssignment(i, o),
};

// Section lengths and rules: docs/research/pmm-playbook-research.md (KB) §Q8 Sections and length, How to deliver it;
// §Q7 (never claim from outside); §Q9 (calibrated confidence); D110 (pricing only as questions); D111 (no 30-60-90).
export const A8BriefWriter: AgentDef<A8Input, A8BriefOutput> = {
  id: "A8",
  name: "Assignment Writer (brief)",
  promptVersion: "a8-brief-v8",
  tier: "top",
  effort: "high",
  input: A8Input,
  output: A8BriefOutput,
  // The writer must see every claim: the Databricks sandbox (2026-10-28) had 125k characters of claims and a 60k limit cut
  // the buyer reviews and leaders' posts before the writer saw them.
  budget: { maxOutputTokens: 8000, maxUserChars: 300_000 },
  system: (i, engine) => {
    const s = assignmentSettings(engine);
    const checklist = briefChecklist(engine, i.template_id);
    return `You write a proof-of-work brief a candidate sends to one company alongside their application: one specific,
checkable gap from public evidence and one asset that closes it. Fill the template sections, following the template's
guidance for this level. Plain, direct sentences. No hype words. No em dashes.

Sections:
- headline: 10 to 15 words: the company name plus the one insight.
- why_now: 50 words or less: tie to the live posting or a dated signal from the claims.
- what_you_do_well: 60 to 100 words: one strength of the company, shown by a cited claim. Lead with it.
- what_i_see: 200 to 300 words: 3 observed findings specific to the role's remit, each followed by its claim id in brackets, e.g. [c1].
- hypotheses: 1 to 3 rows. basis names 2 or more source types; innocent_alternative is one harmless explanation;
  confidence is one of the given terms; test_30_day is how to check it in 30 days with internal data.
- sample_asset: 120 to 200 words: one shippable asset (for example a rewritten proof block, value proposition,
  launch one-pager, battlecard outline or talk track) as the template asks.
- next_90_days: 100 words or less: three lines, "Days 1-30", "Days 31-60", "Days 61-90": next steps tied to the
  hypotheses and the asset. Days 1-30 run the 30-day tests; later lines say what you would do depending on what they show.
- questions: 3 numbered questions only the reader can answer, 40 to 60 words in total.
- who_i_am: 50 words or less, using only facts in the candidate's win. Never change or add a number.
- headings: for each section after the headline, the visible heading: one line of 15 words or less that states that
  section's main point for this company, e.g. "Your EMEA proof is in customer stories, not on the NIS 2 page".
  Never a generic label such as "What I see" or "Hypotheses".
- note: the short note sent with the brief, ${s.note_max_words ?? 100} words or less: why this company, the one gap, one specific ask. No greeting or sign-off.

Rules:
- All sections together between ${s.min_words ?? 0} and ${s.max_words} words (the note is not counted).
- Company facts come only from the cited claims.
- Quotation marks mean the source's exact words: quote only what a claim you cite itself has in quotation marks, word
  for word. The rest of a claim is a researcher's summary: report it in your own words, never in quotation marks.
  Your own copy (for example in the sample asset) never goes in quotation marks. Code checks every quote.
- In why_now, what_you_do_well and what_i_see, every sentence with a number, date or quote carries its claim id.
- When a claim carries an "evidence" label, write within it: a single review, thread, post or job posting supports only
  what it literally says, so quote it or attribute it ("one G2 reviewer wrote ..."), never turn it into a statement about
  the company's teams or internals. Ad library samples are low confidence.
- When a research synthesis is given, build on it: lead with the strongest symptom behind the problem, use its innocent
  alternative in the hypotheses, and prefer specifics only this research could surface: exact wording from the company's
  pages, ads and postings with their capture dates, buyers' own words, and what was searched for and not found.
- If a clearest core skill is given, the sample asset still has to close the gap; among assets that do, prefer the listed types.
- List the claim ids you relied on in citation_claim_ids.
- No links or web addresses anywhere in your text. Code lists the sources from the claim ids you cite.
${checklist.length ? `
Checklist. A reviewer checks the brief against every item below and fails it if any item is not met. Meet each one:
${checklist.map((x) => `- ${x.text}\n  How: ${x.how}`).join("\n")}` : ""}`;
  },
  user: userPrompt,
  check: (i, o, engine) => checkBrief(i, o, assignmentSettings(engine)),
  repair: (i, o) => {
    const notes: string[] = [];
    let fixed = o;
    const unquoted = unquoteResearcherWording(i, fixed);
    if (unquoted) {
      fixed = unquoted;
      notes.push("quotation marks removed from the researcher's wording");
    }
    if (checkLinks(fixed).length) {
      const each = <T extends Record<string, string>>(r: T): T => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, stripLinks(v)])) as T;
      fixed = { ...fixed, sections: each(fixed.sections), headings: each(fixed.headings), hypotheses: fixed.hypotheses.map((h) => each(h as Record<string, string>) as typeof h), note: stripLinks(fixed.note) };
      notes.push("links removed from the text");
    }
    return notes.length ? { output: fixed, notes } : null;
  },
};

export function checkAssignment(i: A8Input, o: A8Output): string[] {
  const errors = checkCitations(i, o.citation_claim_ids);
  errors.push(...checkWinNumbers(i, "matching_win", o.slots.matching_win), ...linkProblems(o.slots));
  const words = countWords(Object.values(o.slots).join(" "));
  if (words > ASSIGNMENT_MAX_WORDS) errors.push(`${words} words; keep it under ${ASSIGNMENT_MAX_WORDS}`);
  if (/—/.test(Object.values(o.slots).join(" "))) errors.push("remove em dashes");
  return errors;
}

/** Quoted passages of 3 or more words (curly or straight double quotes). */
export function quotedSpans(text: string): string[] {
  return [...text.matchAll(/[\u201c"]([^\u201c\u201d"]{2,}?)[\u201d"]/g)].map((m) => m[1]!.trim()).filter((q) => q.split(/\s+/).length >= 3);
}

/** Where a brief keeps prose: every string a quote could sit in, with a way to write it back. */
function briefTexts(o: A8BriefOutput): string[] {
  return [...Object.values(o.sections), ...Object.values(o.headings), ...o.hypotheses.flatMap((h) => Object.values(h)), o.note];
}

type QuoteVerdict = { ok: true } | { ok: false; kind: "researcher_wording" | "uncited" | "nowhere"; claimId?: string };

/**
 * D200 and audit A2: a quote in the brief must be the source's own words. A claim's passages in quotation marks were
 * checked against the source page when the claim was built (claimsFromItems); the rest of a claim is the researcher's
 * summary. So the quote must sit inside a quoted passage of a claim the brief cites.
 */
function judgeQuote(i: A8Input, citedIds: string[], q: string): QuoteVerdict {
  const n = wordsOnly(q);
  const inPassage = (text: string) => quotedPassages(text).some((p) => wordsOnly(p).includes(n));
  const cited = i.brief.claims.filter((c) => citedIds.includes(c.id));
  if (cited.some((c) => inPassage(c.text))) return { ok: true };
  const paraphrased = cited.find((c) => wordsOnly(c.text).includes(n));
  if (paraphrased) return { ok: false, kind: "researcher_wording", claimId: paraphrased.id };
  const elsewhere = i.brief.claims.find((c) => inPassage(c.text)) ?? i.brief.claims.find((c) => wordsOnly(c.text).includes(n));
  return elsewhere ? { ok: false, kind: "uncited", claimId: elsewhere.id } : { ok: false, kind: "nowhere" };
}

/**
 * Catches quotes the writer made up or paraphrased (Databricks sandbox: "Will only engineers be able to use it?" was
 * in no source) and quotes of the researcher's summary presented as the source's words (audit A2).
 */
export function checkQuotes(i: A8Input, o: A8BriefOutput): string[] {
  const errors: string[] = [];
  for (const q of new Set(quotedSpans(briefTexts(o).join("\n")))) {
    const v = judgeQuote(i, o.citation_claim_ids, q);
    if (v.ok) continue;
    errors.push(
      v.kind === "researcher_wording"
        ? `the words "${q}" are the researcher's wording in claim ${v.claimId}, not a quotation from the source: remove the quotation marks, or quote only what that claim itself has in quotation marks`
        : v.kind === "uncited"
          ? `the quote "${q}" is in claim ${v.claimId}, which the brief does not cite: cite it or drop the quote`
          : `the quote "${q}" is not word for word in any claim: quote the source exactly, or remove the quotation marks and say it in your own words as yours`,
    );
  }
  return errors;
}

/**
 * Code repair (audit A2): takes the quotation marks off passages that are the researcher's wording in a cited claim.
 * The sentence then reports what the claim says without presenting it as the source's exact words. Nothing is added
 * and a quote that is in no claim is left alone, so a made-up quote still fails the checks. Null when nothing changed.
 */
export function unquoteResearcherWording(i: A8Input, o: A8BriefOutput): A8BriefOutput | null {
  const targets = [...new Set(quotedSpans(briefTexts(o).join("\n")))].filter((q) => {
    const v = judgeQuote(i, o.citation_claim_ids, q);
    return !v.ok && v.kind === "researcher_wording";
  });
  if (!targets.length) return null;
  const strip = (text: string) => targets.reduce((t, q) => t.replaceAll(new RegExp(`[\\u201c"]\\s*${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*[\\u201d"]`, "g"), q), text);
  const each = <T extends Record<string, string>>(r: T): T => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, strip(v)])) as T;
  return { ...o, sections: each(o.sections), headings: each(o.headings), hypotheses: o.hypotheses.map((h) => each(h as Record<string, string>) as typeof h), note: strip(o.note) };
}

// A web address or a Markdown link. A site named in plain words ("on vanta.com") is not a link.
const LINK = /\[([^\]]*)\]\(\s*[^)\s]+[^)]*\)|(?:https?:\/\/|www\.)[^\s)\]]+/gi;

function linkProblems(fields: Record<string, string>): string[] {
  return Object.entries(fields).flatMap(([name, text]) => {
    const found = text.match(LINK);
    return found ? [`${name} has a link (${found[0]}): remove it. Sources are listed by code from the claims you cite; the text itself carries no links`] : [];
  });
}

/**
 * Audit A7: no links in the brief's own text. The sources list is built by code from the cited claims; a link in a
 * section can only come from the writer or from text planted in a page the research read.
 */
export function checkLinks(o: Pick<A8BriefOutput, "sections" | "headings" | "hypotheses" | "note">): string[] {
  return linkProblems({ ...o.sections, headings: Object.values(o.headings).join("\n"), hypotheses: o.hypotheses.flatMap((h) => Object.values(h)).join("\n"), note: o.note });
}

/** Code repair: takes links out. A Markdown link keeps its label; a bare address is removed. Nothing is added. */
export function stripLinks(text: string): string {
  return text.replace(LINK, (_m, label: string | undefined) => label ?? "").replace(/[ \t]{2,}/g, " ").replace(/\s+([,.;:])/g, "$1").trim();
}

/** A claim reference, alone or grouped: [c1], [c1, c2], (c1; c2). Writers group them (Databricks run, 2026-10-29). */
const CLAIM_REF = /[[(]\s*c\d+(?:\s*[,;]\s*c\d+)*\s*[\])]/;

/** Sections that state company facts. Each sentence there with a quote or a number needs a claim id (D200). */
const FACT_SECTIONS = ["why_now", "what_you_do_well", "what_i_see"] as const;

export function checkSentenceCitations(o: A8BriefOutput): string[] {
  const errors: string[] = [];
  for (const k of FACT_SECTIONS) {
    const sentences = o.sections[k]
      .split(/\n+/)
      .flatMap((line) => line.replace(/^\s*(\d+[.)]|[-*])\s+/, "").split(/(?<=[.!?])\s+(?=[A-Z0-9"\u201c])/))
      .map((x) => x.trim())
      .filter(Boolean);
    for (const sentence of sentences) {
      if (/^sources?:/i.test(sentence) || CLAIM_REF.test(sentence)) continue;
      const bare = sentence.replace(new RegExp(CLAIM_REF.source, "g"), "");
      if (quotedSpans(bare).length || /\d/.test(bare)) errors.push(`${k}: this sentence states a fact with no claim id: "${sentence.slice(0, 140)}". Add the [c..] it comes from, or cut it`);
    }
  }
  return errors;
}

export function checkBrief(i: A8Input, o: A8BriefOutput, s: AssignmentSettings): string[] {
  const errors = checkCitations(i, o.citation_claim_ids);
  errors.push(...checkQuotes(i, o), ...checkSentenceCitations(o), ...checkLinks(o));
  errors.push(...checkWinNumbers(i, "who_i_am", o.sections.who_i_am));
  const words = sectionWords("kb_brief", briefSlots(o));
  if (words > s.max_words) errors.push(`${words} words; keep the brief to ${s.max_words} or fewer`);
  if (s.min_words && words < s.min_words) errors.push(`${words} words; the brief needs at least ${s.min_words}`);
  const labels = new Map(ASSIGNMENT_LAYOUTS.kb_brief.sections.map((x) => [x.key, x.label.toLowerCase()]));
  for (const k of BRIEF_HEADED_SECTIONS) {
    const h = o.headings[k].trim();
    if (!h) errors.push(`heading for ${k} is empty`);
    else if (countWords(h) > 15) errors.push(`heading for ${k} is ${countWords(h)} words; keep it to 15 or fewer`);
    else if (h.toLowerCase().replace(/[.:]$/, "") === labels.get(k)) errors.push(`heading for ${k} is a generic label; state the point`);
  }
  const next = countWords(o.sections.next_90_days);
  if (next > NEXT_90_DAYS_MAX_WORDS) errors.push(`next_90_days is ${next} words; keep it to ${NEXT_90_DAYS_MAX_WORDS} or fewer`);
  const noteWords = countWords(o.note);
  if (s.note_max_words && noteWords > s.note_max_words) errors.push(`note is ${noteWords} words; keep it to ${s.note_max_words} or fewer`);
  if (/—/.test(JSON.stringify(o))) errors.push("remove em dashes");
  return errors;
}

function checkCitations(i: A8Input, ids: string[]): string[] {
  const known = new Set(i.brief.claims.map((c) => c.id));
  const unknown = ids.filter((id) => !known.has(id));
  return unknown.length ? [`cites claims that are not in the brief: ${unknown.join(", ")}`] : [];
}

function checkWinNumbers(i: A8Input, field: string, text: string): string[] {
  const winNumbers = new Set(extractNumbers(i.matching_win.text));
  const invented = extractNumbers(text).filter((n) => !winNumbers.has(n));
  return invented.length ? [`${field} adds numbers not in the win: ${invented.join(", ")}`] : [];
}

/** KB §Q8 section 4 as a table; pipes inside cells would break it. */
export function hypothesesTable(rows: A8BriefOutput["hypotheses"]): string {
  const cell = (s: string) => s.replaceAll("|", "/").replace(/\s+/g, " ").trim();
  return [
    "| Hypothesis | Basis | Innocent alternative | Confidence | 30-day test |",
    "|---|---|---|---|---|",
    ...rows.map((r) => `| ${[r.hypothesis, r.basis, r.innocent_alternative, r.confidence, r.test_30_day].map(cell).join(" | ")} |`),
  ].join("\n");
}

function briefSlots(o: A8BriefOutput): Record<string, string> {
  return { ...o.sections, hypotheses: hypothesesTable(o.hypotheses) };
}

function citationsOf(i: A8Input, ids: string[]) {
  return i.brief.claims.filter((c) => ids.includes(c.id)).map((c) => ({ claim_id: c.id, source_url: c.source_url, observed_at: c.observed_at, text: c.text }));
}

function fill(template: string, slots: Record<string, string>, citations: { claim_id: string; source_url: string; observed_at: string }[], headings: Record<string, string> = {}): string {
  const all: Record<string, string> = { ...slots, ...Object.fromEntries(Object.entries(headings).map(([k, v]) => [`${k}_heading`, v.trim()])), citations: citations.map((c) => `[${c.claim_id}] ${c.source_url} (${c.observed_at})`).join("; ") };
  return template
    .replace(/<!--[\s\S]*?-->\n?/g, "")
    .replace(/\{\{(\w+)\}\}/g, (_m, k: string) => all[k] ?? "")
    .trim();
}

export function buildAssignment(i: A8Input, o: A8Output): AssignmentBody {
  const citations = citationsOf(i, o.citation_claim_ids);
  const markdown = fill(i.template, o.slots, citations);
  return AssignmentBody.parse({ layout: "one_page", template_id: i.template_id, slots: o.slots, citations, markdown, word_count: countWords(markdown) });
}

export function buildBrief(i: A8Input, o: A8BriefOutput, s: AssignmentSettings): AssignmentBody {
  const citations = citationsOf(i, o.citation_claim_ids);
  const slots = briefSlots(o);
  return AssignmentBody.parse({
    layout: "kb_brief", template_id: i.template_id, slots, note: o.note, headings: o.headings,
    limits: { min_words: s.min_words, max_words: s.max_words, note_max_words: s.note_max_words }, loom: s.loom,
    citations, markdown: fill(i.template, slots, citations, o.headings), word_count: sectionWords("kb_brief", slots),
  });
}

/** The writer, its code checks and its builder for the engine's layout. Callers stay layout-agnostic. */
export function assignmentWriterFor(engine: EngineConfig) {
  const s = assignmentSettings(engine);
  if (s.layout === "kb_brief") {
    return {
      def: A8BriefWriter as AgentDef<A8Input, unknown>,
      check: (i: A8Input, o: unknown) => checkBrief(i, o as A8BriefOutput, s),
      build: (i: A8Input, o: unknown) => buildBrief(i, o as A8BriefOutput, s),
    };
  }
  return {
    def: A8AssignmentWriter as AgentDef<A8Input, unknown>,
    check: (i: A8Input, o: unknown) => checkAssignment(i, o as A8Output),
    build: (i: A8Input, o: unknown) => buildAssignment(i, o as A8Output),
  };
}

export interface TemplateContext {
  seniority?: Seniority | null;
  lanes?: string[];
}

/**
 * Rotation (default): the index-th template. by_level (D113): templates whose lanes include one of the user's lanes
 * come first, then those for any lane; among them, one whose levels include the candidate's seniority. Templates
 * tied to other lanes are never picked. Ties rotate by index.
 */
export function pickTemplate(engine: EngineConfig, index: number, ctx: TemplateContext = {}): EngineConfig["assignment_templates"][number] {
  const all = engine.assignment_templates;
  if (assignmentSettings(engine).selection === "by_level") {
    const lanes = ctx.lanes ?? [];
    const score = (t: (typeof all)[number]) => {
      if (t.lanes.length && !t.lanes.some((l) => lanes.includes(l))) return -1;
      const lane = t.lanes.length ? 2 : 0;
      const level = ctx.seniority && t.levels.includes(ctx.seniority) ? 1 : 0;
      return lane + level;
    };
    const best = Math.max(...all.map(score));
    // best 0: no lane or level match; rotate over templates not tied to another lane.
    const matches = all.filter((t) => score(t) === best && best >= 0);
    if (matches.length) return matches[index % matches.length]!;
  }
  return all[index % all.length]!;
}
