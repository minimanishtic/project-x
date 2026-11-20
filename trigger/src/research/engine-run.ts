// Research engine for one company (two-pass design, 2026-10-28): collect with tools (code), read into claims (A14),
// list symptoms (A15), confirm the top symptoms with targeted searches (code + A14), pick 1 to 3 problems (A16).
// Orchestration only: agents stay pure, tools run through their adapters.
import {
  A14EvidenceReader, A15SymptomLister, A16PickAndConfirm, A17UrlFinder, batchItems, briefFromClaims, claimsFromItems, runAgent,
  type A7Output, type AgentContext, type AgentResult, type ProfileSummary,
} from "@app/agents";
import { VendorError } from "@app/integrations/base";
import { googleSearch, mergeItems, plainGet, runNeed, webFetch } from "@app/integrations/research";
import type { Brief, Claim, CollectorId, EvidenceItem, Symptom } from "@app/schemas";
import { absences, collectBuyersSay, collectCompanySays, collectInvestsAndSells, collectPeople, discoverTarget, mentions, type CollectorOutput, type Discovery, type ResearchDeps } from "./collectors";

export type TypedClaim = Claim & { kind: string; tool: string; need: string; date_source: string; collector: CollectorId | "confirm" };

export interface EngineRunResult {
  discovery: Discovery;
  collectors: CollectorOutput[];
  peopleNote: string;
  people: { name: string; title: string | null; profile_url: string }[];
  claims: TypedClaim[];
  droppedClaims: number;
  /** Claims left out because their source item does not say them (audit A2), with the reason. Counted in droppedClaims. */
  unsupportedClaims: { text: string; reason: string }[];
  symptoms: Symptom[];
  confirm: { queries: string[]; items: EvidenceItem[]; claims: TypedClaim[] };
  brief: Brief;
  problems: A7Output;
  absences: string[];
}

/** What kind of source a claim is and how far it can carry (code). The writer and critic both see it. */
/** Titles whose public statements speak for the company (D201): leaders, and anyone in marketing or product. */
export const LEADER_TITLE = /\b(chief|ceo|cmo|cto|cpo|coo|founder|president|vp|vice president|head of|director|marketing|product)\b/i;

export function evidenceLabel(c: { kind: string; source_url: string; need: string; observed_at: string; date_source: string; source_title?: string | null }, domain: string): string {
  const t = sourceType(c, domain);
  if (c.kind === "review") return `one buyer review (${t}): can start a hypothesis, never proves one alone`;
  if (c.kind === "thread") return `one community thread (${t}): can start a hypothesis, never proves one alone`;
  if (c.kind === "ad") return "ad library sample, captured " + c.observed_at + ": low confidence, partial";
  if (c.kind === "job") return c.source_url.includes("greenhouse") || c.need === "jobs" ? "company job posting or job count: the company's own words about hiring" : "job listing";
  if (c.kind === "filing") return "SEC filing: first-hand";
  if (c.need === "people_posts" || c.need === "people_comments") {
    // source_title is "Name, Title" for people's items.
    return LEADER_TITLE.test(c.source_title ?? "")
      ? "first-hand statement by a company leader: use it as the company's own claim, attributed to them by name and title"
      : "one public post by a company employee: says what that person said, not what the company does";
  }
  if (c.need === "people_profiles") return "public profile of a company employee";
  if (t === "company_site") return c.date_source === "fetched" ? `company page as captured on ${c.observed_at}: first-hand` : "company page: first-hand";
  if (t === "company_social") return "company's own social post: first-hand";
  return "third-party article: reports, may repeat the company's own claims";
}

/** Source type for the evidence bar: company voice, customer voice or third party, by item kind and site. */
export function sourceType(c: { kind: string; source_url: string; need: string }, domain: string): string {
  if (c.need === "people_posts") return "company_people";
  if (c.kind === "review" || c.kind === "thread") return "customer_voice";
  if (c.kind === "ad") return "company_ads";
  if (c.kind === "job") return "company_jobs";
  if (c.kind === "filing") return "filing";
  if (c.source_url.toLowerCase().includes(domain.toLowerCase())) return "company_site";
  if (/linkedin\.com\/posts\/|x\.com|twitter\.com|youtube\.com/i.test(c.source_url)) return "company_social";
  return "third_party";
}

async function readCollector(actx: (step: string) => AgentContext, company: { name: string; domain: string }, asOf: string, collector: CollectorId | "confirm", items: EvidenceItem[], absent: string[], now: Date, startId: number, focus: string | null = null, sink?: AgentResult<unknown>[]): Promise<{ claims: TypedClaim[]; dropped: number; unsupported: { text: string; reason: string }[] }> {
  const claims: TypedClaim[] = [];
  const unsupported: { text: string; reason: string }[] = [];
  let dropped = 0;
  for (const [n, batch] of batchItems(items).entries()) {
    const a14 = await runAgent(
      A14EvidenceReader,
      { company, collector: collector === "confirm" ? "invests_and_sells" : collector, as_of: asOf, items: batch.items, offset: batch.offset, absences: n === 0 ? absent : [], focus },
      actx(`research:read:${collector}:${n + 1}`),
    );
    sink?.push(a14);
    // The company's own name is not a figure even when it carries a digit ("6sense").
    const r = claimsFromItems(a14.output.claims, items, now, startId + claims.length, { ignore: [company.name, company.domain] });
    claims.push(...r.claims.map((c) => ({ ...c, collector })));
    dropped += r.dropped;
    unsupported.push(...r.unsupported.map((u) => ({ text: u.text, reason: u.reason })));
  }
  return { claims, dropped, unsupported };
}

export async function runResearchEngine(
  d: ResearchDeps,
  actx: (step: string) => AgentContext,
  /** sink receives every agent run, for agent_runs in the pipeline. */
  input: { name: string; domain: string; profile: ProfileSummary; now: Date; log?: (l: string) => void; sink?: AgentResult<unknown>[] },
): Promise<EngineRunResult> {
  const log = input.log ?? (() => {});
  const asOf = input.now.toISOString().slice(0, 10);
  const company = { name: input.name, domain: input.domain };

  log("discover identifiers (homepage links, review-site search)");
  const discovery = await discoverTarget(d, input.name, input.domain);
  const t = discovery.target;

  log("collect: 4 collectors in parallel");
  const [a, b, c, p] = await Promise.all([collectCompanySays(d, t, discovery.links, discovery.linkedinPage), collectInvestsAndSells(d, t), collectBuyersSay(d, t), collectPeople(d, t)]);
  const collectors: CollectorOutput[] = [a, b, c, { collector: p.collector, needs: p.needs }];
  // Apify refused runs for the whole account: stop before any reading, rather than write from free sources alone.
  if (d.env.apify.blocked) throw new VendorError(`research stopped: apify account blocked (${d.env.apify.blocked})`, "apify", "terminal", 403);
  const absent = absences(collectors);

  log("read: evidence reader per collector");
  const claims: TypedClaim[] = [];
  const unsupported: { text: string; reason: string }[] = [];
  let dropped = 0;
  for (const col of collectors) {
    // Search results are leads; their fetched pages are read instead (D192).
    const items = col.needs.flatMap((n) => n.items).filter((i) => i.kind !== "search_result" || i.need === "reddit");
    if (!items.length) continue;
    const r = await readCollector(actx, company, asOf, col.collector, items, absent.filter((x) => col.needs.some((n) => x.startsWith(`${n.need}:`))), input.now, claims.length + 1, null, input.sink);
    claims.push(...r.claims);
    dropped += r.dropped;
    unsupported.push(...r.unsupported);
  }

  log(`symptoms from ${claims.length} claims (${unsupported.length} dropped: not in their source)`);
  const typed = claims.map((cl) => ({ id: cl.id, section: cl.section, text: cl.text, observed_at: cl.observed_at, source_type: sourceType(cl, input.domain), source_url: cl.source_url }));
  const a15 = await runAgent(A15SymptomLister, { company, as_of: asOf, claims: typed, absences: absent }, actx("research:symptoms"));
  input.sink?.push(a15);
  const symptoms = a15.output.symptoms;

  log("confirm: targeted searches for the top 3 symptoms");
  const queries = [...new Set(symptoms.slice(0, 3).flatMap((s) => s.confirm_queries))].slice(0, 9);
  let confirmItems: EvidenceItem[] = [];
  let confirmClaims: TypedClaim[] = [];
  if (queries.length) {
    const found = await runNeed({
      need: "confirm_search",
      collector: "invests_and_sells",
      minimum: 5,
      usable: (it) => mentions(it, t),
      layers: [
        () => [
          googleSearch(d.env, "confirm_search", queries, { afterDays: 365, perQuery: 5 }),
          ...(d.findUrls
            ? [
                {
                  tool: "claude:web-search",
                  run: async () => {
                    const res = await d.findUrls!(queries);
                    const items = res.map((r): EvidenceItem => ({ need: "confirm_search", tool: "claude:web-search", kind: "search_result", url: r.url, observed_at: null, fetched_at: asOf, title: r.title, text: r.title ?? r.url, meta: { query: r.query } }));
                    return { items: items.filter((i) => /^https?:\/\/\S+\.\S+/.test(i.url)), returned: res.length, costUsd: 0 };
                  },
                },
              ]
            : []),
        ],
      ],
    });
    const already = new Set(collectors.flatMap((col) => col.needs.flatMap((n) => n.items.map((i) => i.url))));
    const urls = [...new Set(found.items.map((i) => i.url))].filter((u) => !already.has(u)).slice(0, 10);
    const pages = await runNeed({
      need: "confirm_pages",
      collector: "invests_and_sells",
      minimum: Math.min(5, urls.length || 1),
      usable: (it) => it.text.length >= 300 && mentions(it, t),
      layers: [() => urls.map((u) => webFetch(d.env, "confirm_pages", u)), () => urls.map((u) => plainGet(d.env, "confirm_pages", u))],
    });
    confirmItems = mergeItems(pages.items, found.items.filter((i) => /reddit\.com/i.test(i.url)));
    collectors.push({ collector: "invests_and_sells", needs: [found, pages] });
    if (confirmItems.length) {
      const focus = `confirming or refuting these symptoms: ${symptoms.slice(0, 3).map((s) => s.statement).join(" | ")}. Report what the items show, including evidence against.`;
      const r = await readCollector(actx, company, asOf, "confirm", confirmItems, [], input.now, claims.length + 1, focus, input.sink);
      confirmClaims = r.claims;
      dropped += r.dropped;
      unsupported.push(...r.unsupported);
    }
  }

  const all = [...claims, ...confirmClaims];
  const brief = briefFromClaims(input.domain, all, dropped, input.now);
  const claimTypes = Object.fromEntries(all.map((cl) => [cl.id, sourceType(cl, input.domain)]));

  log("pick and confirm");
  const a16 = await runAgent(A16PickAndConfirm, { company, symptoms, brief, claim_types: claimTypes, profile: input.profile }, actx("research:pick"));
  input.sink?.push(a16);

  return {
    discovery,
    collectors,
    peopleNote: p.peopleNote,
    people: [...p.people, ...p.recruiters].map((x) => ({ name: x.name, title: x.title, profile_url: x.profile_url })),
    claims: all,
    droppedClaims: dropped,
    unsupportedClaims: unsupported,
    symptoms,
    confirm: { queries, items: confirmItems, claims: confirmClaims },
    brief,
    problems: a16.output,
    absences: absent,
  };
}

/** Claude web search used only to find URLs (A17, D192). */
export function urlFinder(actx: (step: string) => AgentContext, company: { name: string; domain: string }, asOf: string, sink?: AgentResult<unknown>[]) {
  let n = 0;
  return async (queries: string[]) => {
    n++;
    const r = await runAgent(A17UrlFinder, { company, as_of: asOf, queries }, actx(`research:url-finder:${n}`));
    sink?.push(r);
    return r.output.results;
  };
}
