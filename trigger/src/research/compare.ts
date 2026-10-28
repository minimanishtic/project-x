// Side-by-side of the old research path (A6 Claude web search, A7) and the new one (tools, A14 to A16) for one company.
// Code only: counts and lists, no judgement. The reader judges the briefs.
import type { A7Output } from "@app/agents";
import type { Brief, Claim } from "@app/schemas";

/** Source type from the URL alone (the old path has no item kinds). Same buckets as sourceType in engine-run. */
export function sourceTypeFromUrl(url: string, domain: string): string {
  const u = url.toLowerCase();
  if (u.includes(domain.toLowerCase())) return /careers|jobs/.test(u) ? "company_jobs" : "company_site";
  if (/greenhouse\.io|lever\.co|ashbyhq\.com|indeed\.com|google\.com\/search.*jobs/.test(u)) return "company_jobs";
  if (/sec\.gov/.test(u)) return "filing";
  if (/ad-library|ads\/library|adstransparency/.test(u)) return "company_ads";
  if (/g2\.com|capterra\.com|trustradius\.com|reddit\.com|news\.ycombinator\.com|gartner\.com\/reviews|peerspot/.test(u)) return "customer_voice";
  if (/linkedin\.com\/posts|x\.com|twitter\.com|youtube\.com/.test(u)) return "company_social";
  return "third_party";
}

const host = (u: string) => u.replace(/^https?:\/\/(www\.)?/, "").split("/")[0]!.toLowerCase();
const key = (u: string) => u.replace(/^https?:\/\/(www\.)?/, "").split(/[?#]/)[0]!.replace(/\/+$/, "").toLowerCase();

export interface SideStats {
  claims: number;
  sources: number;
  domains: number;
  by_type: Record<string, number>;
  by_section: Record<string, number>;
  dated_last_6_months: number;
  dated_last_12_months: number;
}

export function sideStats(brief: Brief, domain: string, today: string): SideStats {
  const by_type: Record<string, number> = {};
  const by_section: Record<string, number> = {};
  for (const c of brief.claims) {
    const t = sourceTypeFromUrl(c.source_url, domain);
    by_type[t] = (by_type[t] ?? 0) + 1;
    by_section[c.section] = (by_section[c.section] ?? 0) + 1;
  }
  const since = (days: number) => new Date(Date.parse(today) - days * 86_400_000).toISOString().slice(0, 10);
  return {
    claims: brief.claims.length,
    sources: new Set(brief.claims.map((c) => key(c.source_url))).size,
    domains: new Set(brief.claims.map((c) => host(c.source_url))).size,
    by_type,
    by_section,
    dated_last_6_months: brief.claims.filter((c) => c.observed_at >= since(183)).length,
    dated_last_12_months: brief.claims.filter((c) => c.observed_at >= since(365)).length,
  };
}

export interface ProblemCheck {
  statement: string;
  claims: number;
  distinct_sources: number;
  source_types: string[];
  /** KB evidence bar for an inferred problem: 2+ source types. Observed problems can rest on one first-hand source. */
  two_source_types: boolean;
  why_credible: string;
}

export function problemChecks(out: A7Output, brief: Brief, domain: string): ProblemCheck[] {
  const byId = new Map<string, Claim>(brief.claims.map((c) => [c.id, c]));
  return out.problems.map((p) => {
    const cs = p.evidence_claim_ids.map((id) => byId.get(id)).filter((c): c is Claim => !!c);
    const types = [...new Set(cs.map((c) => sourceTypeFromUrl(c.source_url, domain)))];
    return { statement: p.statement, claims: cs.length, distinct_sources: new Set(cs.map((c) => key(c.source_url))).size, source_types: types, two_source_types: types.length >= 2, why_credible: p.why_credible };
  });
}

export interface ComparisonInput {
  company: string;
  domain: string;
  today: string;
  old: { brief: Brief; problems: A7Output; costUsd: number; webSearches: number; briefMd: string | null; words: number | null; criticFirst: boolean | null };
  new: { brief: Brief; problems: A7Output; costUsd: number; briefMd: string | null; words: number | null; criticFirst: boolean | null };
}

export function comparisonMarkdown(i: ComparisonInput): string {
  const o = sideStats(i.old.brief, i.domain, i.today);
  const n = sideStats(i.new.brief, i.domain, i.today);
  const types = [...new Set([...Object.keys(o.by_type), ...Object.keys(n.by_type)])].sort();
  const sections = [...new Set([...Object.keys(o.by_section), ...Object.keys(n.by_section)])].sort();
  const oldKeys = new Set(i.old.brief.claims.map((c) => key(c.source_url)));
  const newKeys = new Set(i.new.brief.claims.map((c) => key(c.source_url)));
  const both = [...oldKeys].filter((k) => newKeys.has(k));
  const onlyOld = [...new Set(i.old.brief.claims.filter((c) => !newKeys.has(key(c.source_url))).map((c) => c.source_url))];
  const row = (label: string, a: string | number, b: string | number) => `| ${label} | ${a} | ${b} |`;
  const yn = (v: boolean | null) => (v === null ? "n/a" : v ? "yes" : "no");
  const problems = (label: string, out: A7Output, brief: Brief) =>
    out.insufficient_public_evidence
      ? [`**${label}:** no problem picked (insufficient public evidence): ${out.missing_evidence ?? ""}`]
      : [
          `**${label}:**`,
          ...problemChecks(out, brief, i.domain).map(
            (p, k) => `${k + 1}. ${p.statement}\n   - ${p.claims} claims, ${p.distinct_sources} distinct sources, source types: ${p.source_types.join(", ") || "none"}; two source types: ${p.two_source_types ? "yes" : "no"}\n   - Why credible: ${p.why_credible}`,
          ),
        ];
  return [
    `# ${i.company}: old vs new research (${i.today})`,
    "",
    "Same company, same CV, same day. Old = Claude web search (A6) then A7. New = tools collect, Claude reads (A14), symptoms (A15), confirm, pick (A16). Both briefs are written by the same writer and critic (A8, A13).",
    "",
    "## Evidence",
    "",
    "| | Old | New |",
    "|---|---|---|",
    row("Claims kept", o.claims, n.claims),
    row("Distinct sources (URLs)", o.sources, n.sources),
    row("Distinct sites", o.domains, n.domains),
    row("Claims dated in the last 6 months", o.dated_last_6_months, n.dated_last_6_months),
    row("Claims dated in the last 12 months", o.dated_last_12_months, n.dated_last_12_months),
    row("Claims dropped by code (no URL or date)", i.old.brief.dropped_claims, i.new.brief.dropped_claims),
    ...types.map((t) => row(`Source type: ${t}`, o.by_type[t] ?? 0, n.by_type[t] ?? 0)),
    ...sections.map((s) => row(`Section: ${s}`, o.by_section[s] ?? 0, n.by_section[s] ?? 0)),
    row("Claude cost, research and pick (USD)", i.old.costUsd.toFixed(4), i.new.costUsd.toFixed(4)),
    row("Claude web searches", i.old.webSearches, "URL finder only"),
    "",
    `Sources found by both: ${both.length}. Sources only the old path found: ${onlyOld.length}.`,
    ...onlyOld.slice(0, 25).map((u) => `- ${u}`),
    "",
    "## Problems picked",
    "",
    ...problems("Old", i.old.problems, i.old.brief),
    "",
    ...problems("New", i.new.problems, i.new.brief),
    "",
    "## Briefs",
    "",
    "| | Old | New |",
    "|---|---|---|",
    row("Words", i.old.words ?? "n/a", i.new.words ?? "n/a"),
    row("Critic passed first time", yn(i.old.criticFirst), yn(i.new.criticFirst)),
    "",
    "Old brief: 05-old-brief.md. New brief: 04-brief.md. Read them side by side; the numbers above do not judge quality.",
  ].join("\n");
}
