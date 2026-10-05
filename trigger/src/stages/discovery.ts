// Discovery leads from live job listings (Test 1 finding: discovery must not come from model memory).
// Companies currently hiring for the user's target lanes, from Apify job boards per market. A3 verifies them and
// finds more with web search. No LinkedIn (the adapter drops LinkedIn URLs).
import type { CallContext } from "@app/integrations/base";
import type { ApifyJobs, ApifySource } from "@app/integrations/jobs";

export interface HiringLead {
  company: string;
  titles: string[];
  location: string | null;
  url: string;
  sources: string[];
  postings: number;
}

export interface LeadQuery {
  source: ApifySource;
  country: "US" | "IN";
  query: string;
  results: number;
  error?: string;
}

/** Job-board query for a lane id: "product" -> "product manager", "category_management" -> "category manager". */
export function laneQuery(lane: string): string {
  const words = lane.replace(/_/g, " ").trim().toLowerCase();
  if (/\bmanagement$/.test(words)) return words.replace(/management$/, "manager");
  if (!/\s/.test(words)) return `${words} manager`;
  return words;
}

const BOARDS: Record<"US" | "IN", ApifySource[]> = { US: ["apify_indeed", "apify_google_jobs"], IN: ["apify_naukri", "apify_google_jobs"] };

export async function collectHiringLeads(
  apify: Pick<ApifyJobs, "search">,
  input: { lanes: string[]; markets: ("US" | "IN")[]; maxPerQuery: number; excludeTitles: string[]; maxLeads?: number },
  ctx: CallContext,
): Promise<{ leads: HiringLead[]; queries: LeadQuery[] }> {
  const queries: LeadQuery[] = [];
  const byCompany = new Map<string, HiringLead>();
  const excluded = input.excludeTitles.map((t) => t.toLowerCase());
  for (const country of input.markets) {
    for (const lane of input.lanes) {
      const query = laneQuery(lane);
      for (const source of BOARDS[country]) {
        try {
          // company "" so postings keep the employer the board reports.
          const jobs = await apify.search(source, { query, country, maxItems: input.maxPerQuery, company: "" }, ctx);
          queries.push({ source, country, query, results: jobs.length });
          for (const j of jobs) {
            const name = j.company.trim();
            if (!name || excluded.some((t) => j.title.toLowerCase().includes(t))) continue;
            const key = name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
            const lead = byCompany.get(key) ?? { company: name, titles: [], location: j.location, url: j.url, sources: [], postings: 0 };
            lead.postings++;
            if (!lead.titles.includes(j.title) && lead.titles.length < 3) lead.titles.push(j.title);
            if (!lead.sources.includes(source)) lead.sources.push(source);
            byCompany.set(key, lead);
          }
        } catch (e) {
          queries.push({ source, country, query, results: 0, error: e instanceof Error ? e.message : String(e) });
        }
      }
    }
  }
  const leads = [...byCompany.values()].sort((a, b) => b.postings - a.postings).slice(0, input.maxLeads ?? 60);
  return { leads, queries };
}
