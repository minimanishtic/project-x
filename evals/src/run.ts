// Eval runner (BUILD_PLAN 1.16, SPEC 10.3). Runs the agents headless over the engine's eval profiles, applies the
// automated checks and writes a blind-rating report plus a CSV for practitioner scores.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  A6ResearchAnalyst, A7ProblemFinder, A9RoleMatcher, A10CvTailor, A11StakeholderMapper, A12OutreachWriter, A18LinkedInWriter, checkLinkedIn, finaliseLinkedIn, noteAnnouncesWork, noteWording, linkedinCritic,
  assignmentSettings, assignmentWriterFor, stakeholdersFor, checkOutreach, compileFilters, assignmentCritic, emailCritic, finaliseBrief, finaliseEmails, pickTemplate,
  profileSummary, runAgent, runWithCritic, withFacts, type AgentContext, type LlmClient,
} from "@app/agents";
import { CYCLE_CAPS, connectionNote, extractNumbers, factLock, prefilterCompany, weightedScore } from "@app/core";
import { loadEngine } from "@app/engines";
import { ASSIGNMENT_LAYOUTS, CanonicalCv, Preferences, assignmentLimits, countWords, type EngineFunction } from "@app/schemas";
import { renderAssignmentPdf } from "@app/docs";
import { runShortlist } from "../../trigger/src/stages/shortlist";

export interface EvalProfile {
  id: string;
  cv: CanonicalCv;
  preferences: Preferences;
  expected: { markets: string[]; excluded_industries: string[]; stages: string[]; min_companies: number };
}

export interface Check {
  profile: string;
  name: string;
  pass: boolean;
  detail: string;
}

export interface RatedItem {
  item_id: string;
  profile: string;
  type: "shortlist" | "assignment" | "cv" | "email";
  content: string;
}

export interface EvalResult {
  fn: EngineFunction;
  engineVersion: string;
  mode: string;
  checks: Check[];
  items: RatedItem[];
  fitScores: number[];
  costUsd: number;
  errors: { profile: string; stage: string; message: string }[];
}

export function loadProfiles(fn: EngineFunction): EvalProfile[] {
  const dir = join(loadEngine(fn).dir, "evals", "v1");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => {
      const raw = JSON.parse(readFileSync(join(dir, f), "utf8"));
      return { id: raw.id, cv: withFacts(CanonicalCv.parse(raw.cv)), preferences: Preferences.parse(raw.preferences), expected: raw.expected };
    });
}

/** A fixed example link: the eval writes no rows, so no real token exists (D158). */
const EVAL_BRIEF_URL = "http://localhost:3000/b/EVALEVALEVALEVALEVALEVALEVALEVAL";

function syntheticPostings(company: string) {
  return [
    { title: "Senior Product Manager", company, location: "Remote", remote: true, description: "Own onboarding and activation. 8+ years of experience." },
    { title: "Product Intern", company, location: "Remote", remote: true, description: "Summer internship." },
    { title: "Account Executive", company, location: "Remote", remote: true, description: "Quota-carrying sales role." },
  ];
}

export async function runEval(opts: {
  fn: EngineFunction; llm: LlmClient; mode: string; now: Date; limit?: number; companiesPerProfile?: number;
  /** Run these profiles instead of the engine's eval set (live run on a real CV, task 1.17). */
  profiles?: EvalProfile[];
}): Promise<EvalResult> {
  const loaded = loadEngine(opts.fn);
  const engine = loaded.config;
  const profiles = (opts.profiles ?? loadProfiles(opts.fn)).slice(0, opts.limit ?? 10);
  const res: EvalResult = { fn: opts.fn, engineVersion: engine.version, mode: opts.mode, checks: [], items: [], fitScores: [], costUsd: 0, errors: [] };
  const check = (profile: string, name: string, pass: boolean, detail = "") => res.checks.push({ profile, name, pass, detail });
  let seq = 0;
  const item = (profile: string, type: RatedItem["type"], content: string) => res.items.push({ item_id: `I${String(++seq).padStart(3, "0")}`, profile, type, content });

  for (const p of profiles) {
    const actx: AgentContext = { llm: opts.llm, engine, call: { userId: null, campaignId: null, step: `eval:${p.id}` } };
    const filters = compileFilters({ preferences: p.preferences, rejections: [] }, null, engine);
    try {
      const sl = await runShortlist(actx, { cv: p.cv, filters, excludeDomains: [], n: CYCLE_CAPS.approvedCompanies, now: opts.now });
      res.costUsd += sl.runs.reduce((s, r) => s + r.costUsd, 0);
      res.fitScores.push(...sl.picked.map((x) => x.fit.fit_score));
      check(p.id, "shortlist has enough companies", sl.picked.length >= Math.min(p.expected.min_companies, 15), `${sl.picked.length} picked`);
      const violations = sl.picked.filter((x) => prefilterCompany(x.company, filters).decision === "reject");
      check(p.id, "hard filters respected", violations.length === 0, violations.map((v) => v.company.domain).join(", "));
      check(p.id, "signals all sourced", sl.picked.every((x) => x.signals.every((s) => s.source_url && s.observed_at)));
      item(p.id, "shortlist", sl.picked.map((x, i) => `${i + 1}. ${x.company.name} (${x.company.industry}, ${x.company.stage ?? "stage unknown"}): ${x.whyYou}`).join("\n"));

      for (const pick of sl.picked.slice(0, opts.companiesPerProfile ?? 2)) {
        const a6 = await runAgent(A6ResearchAnalyst, { company: pick.company, as_of: opts.now.toISOString().slice(0, 10), function: opts.fn }, actx);
        const brief = finaliseBrief(a6.output, pick.company.domain, opts.now);
        check(p.id, "brief claims cited", brief.claims.every((c) => c.source_url.startsWith("http") && c.observed_at), `${brief.claims.length} kept, ${brief.dropped_claims} dropped`);
        const summary = profileSummary(p.cv, filters);
        const a7 = await runAgent(A7ProblemFinder, { brief, profile: summary }, actx);
        if (a7.output.insufficient_public_evidence) {
          // Valid outcome: no invented problem. The rest of this company's pipeline is skipped, as in the workflow.
          check(p.id, "problem finder: insufficient evidence has a reason", !!a7.output.missing_evidence, a7.output.missing_evidence ?? "");
          res.costUsd += a6.costUsd + a7.costUsd;
          continue;
        }
        const prob = a7.output.problems[0]!;
        const win = p.cv.roles.flatMap((r) => r.bullets).find((b) => b.id === prob.matching_win_id);
        const tpl = pickTemplate(engine, 0, { seniority: p.cv.seniority, lanes: p.preferences.target_lanes });
        const settings = assignmentSettings(engine);
        if (settings.selection === "by_level") check(p.id, "assignment template fits the candidate's level and lane", (!tpl.levels.length || tpl.levels.includes(p.cv.seniority)) && (!tpl.lanes.length || tpl.lanes.some((l) => p.preferences.target_lanes.includes(l))), `${tpl.id} for ${p.cv.seniority}`);
        const a8in = { company_name: pick.company.name, template_id: tpl.id, template: loaded.templates[tpl.id]!, problem: prob, brief, matching_win: { id: win?.id ?? "", text: win?.text ?? "" } };
        const writer = assignmentWriterFor(engine);
        const a8 = await runWithCritic(writer.def, a8in, actx, assignmentCritic(actx, a8in));
        const body = writer.build(a8in, a8.output);
        const lim = assignmentLimits(body);
        check(p.id, "assignment within word limits", body.word_count <= lim.max_words && body.word_count >= (lim.min_words ?? 0), `${body.word_count} words (${lim.min_words ?? 0}-${lim.max_words})`);
        if (lim.note_max_words) check(p.id, "note within word limit", countWords(body.note ?? "") <= lim.note_max_words && !!body.note, `${countWords(body.note ?? "")} words`);
        check(p.id, "assignment cites only kept claims", body.citations.every((c) => brief.claims.some((k) => k.id === c.claim_id)));
        check(p.id, "assignment PDF renders", (await renderAssignmentPdf(body, { candidateName: p.cv.name, companyName: pick.company.name })).byteLength > 0);
        item(p.id, "assignment", body.note ? `${body.markdown}\n\n--- note ---\n${body.note}` : body.markdown);
        const keys = ASSIGNMENT_LAYOUTS[body.layout];

        // Roles: prefilter + rubric (synthetic postings so the eval does not depend on live boards).
        const postings = syntheticPostings(pick.company.name);
        const kept = postings.filter((j) => !/intern/i.test(j.title) && !/executive/i.test(j.title));
        const a9 = await runAgent(A9RoleMatcher, {
          role: kept[0]!, profile: summary, cv_keywords: p.cv.skills,
          preferences: { seniority_levels: filters.seniority_levels, allow_c_level: filters.allow_c_level, preferred_locations: p.preferences.locations.preferred, relocation_ok: [], excluded_onsite: [], remote: p.preferences.remote },
        }, actx);
        const roleScore = weightedScore(a9.output.scores.map((s) => ({ id: s.criterion_id, score: s.score })), Object.fromEntries(engine.role_rubric.criteria.map((c) => [c.id, c.weight])));
        check(p.id, "role scored on every rubric criterion", a9.output.scores.length === engine.role_rubric.criteria.length, `score ${roleScore}`);

        const a10 = await runAgent(A10CvTailor, { cv: p.cv, role: { title: kept[0]!.title, company: pick.company.name, description: kept[0]!.description }, jd_keywords: [], company_tier: brief.company_tier }, actx);
        const lock = factLock(p.cv, a10.output);
        check(p.id, "tailored CV passes fact-lock", lock.errors.length === 0, lock.errors.join("; "));
        if (a10.repaired?.length) check(p.id, "tailored CV: code put the CV's own wording back", true, a10.repaired.join("; "));
        item(p.id, "cv", [a10.output.headline, a10.output.summary, ...a10.output.roles.flatMap((r) => [`${r.title}, ${r.employer}`, ...r.bullets.map((b) => `- ${b.text}`)])].join("\n"));

        const people = [{ apollo_id: "e1", first_name: "Jordan", title: "VP Product" }, { apollo_id: "e2", first_name: "Sam", title: "Product Recruiter" }];
        const targets = stakeholdersFor(engine, { stage: pick.company.stage, lanes: p.preferences.target_lanes });
        check(p.id, "stakeholder targets for the company's stage", targets.length > 0, `${pick.company.stage ?? "unknown"}: ${targets.map((s) => s.title).join(", ")}`);
        const a11 = await runAgent(A11StakeholderMapper, { company: { name: pick.company.name, size: pick.company.size }, people, targets }, actx);
        check(p.id, "stakeholders mapped to the engine titles", a11.output.ranked.length > 0);
        const a12in = {
          sender_name: p.cv.name, company_name: pick.company.name, contact: { first_name: "Jordan", title: "VP Product" },
          angle: { id: engine.outreach_angles[0]!.id, description: engine.outreach_angles[0]!.description, template: loaded.templates[engine.outreach_angles[0]!.id]! },
          problem: prob.statement, assignment_title: body.slots[keys.titleKey] ?? "", claims: brief.claims.filter((c) => prob.evidence_claim_ids.includes(c.id)), matching_win: body.slots[keys.winKey] ?? "",
          brief_url: EVAL_BRIEF_URL,
        };
        const a12 = await runWithCritic(A12OutreachWriter, a12in, actx, emailCritic(actx, a12in));
        const mail = finaliseEmails(a12.output, p.cv.name, EVAL_BRIEF_URL);
        check(p.id, "email within word limits", checkOutreach(a12in, a12.output, engine).length === 0);
        check(p.id, "brief link in the first email only (D158)", mail.initial.includes(EVAL_BRIEF_URL) && ![mail.follow_up_1, mail.follow_up_2].some((m) => m.includes(EVAL_BRIEF_URL)));
        check(p.id, "signature on every email", [mail.initial, mail.follow_up_1, mail.follow_up_2].every((m) => m.endsWith(p.cv.name)));
        item(p.id, "email", `Subject: ${mail.subject}\n\n${mail.initial}\n\n--- follow-up 1 ---\n${mail.follow_up_1}\n\n--- follow-up 2 ---\n${mail.follow_up_2}`);
        // D211: the same contact reached on LinkedIn (no email): a connection note, a message once accepted, one follow-up.
        // D237: the note is the engine's fixed wording filled in by code; the writer produces the other two.
        const a18in = {
          sender_name: a12in.sender_name, company_name: a12in.company_name, contact: a12in.contact, template: loaded.templates[engine.linkedin_outreach?.template.id ?? ""] ?? "",
          problem: a12in.problem, assignment_title: a12in.assignment_title, claims: a12in.claims, matching_win: a12in.matching_win, brief_url: EVAL_BRIEF_URL,
        };
        const a18 = await runWithCritic(A18LinkedInWriter, a18in, actx, linkedinCritic(actx, a18in));
        const li = finaliseLinkedIn(a18.output, EVAL_BRIEF_URL);
        check(p.id, "LinkedIn messages within character limits", checkLinkedIn(a18in, a18.output, engine).length === 0, checkLinkedIn(a18in, a18.output, engine).join("; "));
        const note = connectionNote(noteWording(engine), { firstName: a18in.contact.first_name, sender: p.cv.name, title: (p.cv.roles.find((r) => r.end === "present") ?? p.cv.roles[0])?.title ?? null, company: a18in.company_name, audience: "lead", seed: `${p.id}:${a18in.contact.first_name}` });
        check(p.id, "connection note within 200 characters, with no claim, number or mention of the brief (D237)", [...note].length <= 200 && !/[{}]/.test(note) && extractNumbers(note).length === 0 && noteAnnouncesWork(note) === null, note);
        check(p.id, "brief link in the LinkedIn message only (D211)", li.message.includes(EVAL_BRIEF_URL) && ![note, li.follow_up].some((m) => m.includes(EVAL_BRIEF_URL)));
        item(p.id, "email", `LinkedIn connection note (fixed wording):\n${note}\n\n--- message after they accept ---\n${li.message}\n\n--- follow-up ---\n${li.follow_up}`);
        res.costUsd += [a6, a7, a8, a9, a10, a11, a12, a18].reduce((s, r) => s + r.costUsd, 0);
      }
    } catch (e) {
      res.errors.push({ profile: p.id, stage: "pipeline", message: e instanceof Error ? e.message : String(e) });
      check(p.id, "pipeline completed", false, e instanceof Error ? e.message : String(e));
    }
  }
  return res;
}

/** D25 calibration: thresholds from the P75 and P25 of a score sample. */
export function calibrate(scores: number[]): { approve: number; review: number; n: number } | null {
  if (scores.length < 20) return null;
  const s = [...scores].sort((a, b) => a - b);
  const q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]!;
  return { approve: Math.round(q(0.75)), review: Math.round(q(0.25)), n: s.length };
}

/** Blind items: shuffled with a fixed seed so the rater cannot infer profile order or versions. */
export function blind<T>(items: T[], seed = 7): T[] {
  const a = [...items];
  let x = seed;
  for (let i = a.length - 1; i > 0; i--) {
    x = (x * 1103515245 + 12345) % 2147483648;
    const j = x % (i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export function renderReport(r: EvalResult, when: Date): { markdown: string; csv: string; summary: Record<string, unknown> } {
  const byName = new Map<string, { pass: number; total: number }>();
  for (const c of r.checks) {
    const v = byName.get(c.name) ?? { pass: 0, total: 0 };
    v.total++;
    if (c.pass) v.pass++;
    byName.set(c.name, v);
  }
  const cal = calibrate(r.fitScores);
  const lines = [
    `# Eval report: ${r.fn} engine ${r.engineVersion}`,
    "",
    `Run: ${when.toISOString()} | Mode: **${r.mode}** | LLM spend: $${r.costUsd.toFixed(4)} | Profiles: synthetic DRAFT set (engines/${r.fn}/evals/v1)`,
    r.mode === "demo"
      ? "\n> Demo mode: outputs come from the offline demo model, not Claude. Automated checks test the pipeline and guardrails only. Ratings are meaningless until a live run (NEEDS-KEY: ANTHROPIC_API_KEY)."
      : "",
    "",
    "## Automated checks",
    "",
    "| Check | Passed |",
    "|---|---|",
    ...[...byName.entries()].map(([k, v]) => `| ${k} | ${v.pass}/${v.total} |`),
    "",
    `Pipeline errors: ${r.errors.length ? r.errors.map((e) => `${e.profile}: ${e.message}`).join("; ") : "none"}`,
    "",
    "## Calibration (D25)",
    "",
    cal ? `From ${cal.n} fit scores: suggested approve threshold ${cal.approve} (P75), review threshold ${cal.review} (P25).` : "Not enough scores to calibrate (need 20).",
    "",
    "## Items for blind rating",
    "",
    "Rate each item 1 to 10 in the CSV (`score_1_10`). 7+ means you would show it to a paying user. Release bar: 7+ on 80% of items.",
    "",
    ...blind(r.items).flatMap((i) => [`### ${i.item_id} (${i.type})`, "", "```", i.content, "```", ""]),
  ];
  const csv = ["item_id,type,score_1_10,notes", ...blind(r.items).map((i) => `${i.item_id},${i.type},,`)].join("\n") + "\n";
  const failed = r.checks.filter((c) => !c.pass);
  return {
    markdown: lines.filter((l) => l !== undefined).join("\n"),
    csv,
    summary: { fn: r.fn, engineVersion: r.engineVersion, mode: r.mode, checks: Object.fromEntries(byName), failed, calibration: cal, costUsd: r.costUsd, items: r.items.length, key: blind(r.items).map((i) => ({ item_id: i.item_id, profile: i.profile })) },
  };
}
