// Apify job actors (fallback only, D14, D26). No LinkedIn actors (D15).
// Run endpoint (docs, accessed 2026-10-04): POST https://api.apify.com/v2/acts/{owner~name}/run-sync-get-dataset-items
// (Apify API reference "Run Actor synchronously and get dataset items"; runs over 300 s return HTTP 408.)
// Actor ids and input quirks reused from gods-i:config/apify_actors.yaml and gods-i:scrapers/_actor_inputs.py;
// Google Jobs actors chosen from the Apify Store on 2026-10-04 (johnvc: rating 4.55, 382 monthly users).
import { NeedsKeyError } from "@app/core/env";
import { callVendor, type AdapterRuntime, type CallContext } from "../base/call";
import { classifyHttpStatus, VendorError } from "../base/errors";
import { htmlToText, isLinkedInUrl, type JobPosting, type JobSource } from "./types";
import type { Fetch } from "./ats";

export type ApifySource = Extract<JobSource, "apify_indeed" | "apify_google_jobs" | "apify_naukri">;

export interface ActorConfig {
  primary: string;
  backup: string;
  /** Per-source daily run cap (gods-i:config/apify_actors.yaml). */
  dailyRunCap: number;
  /** Primary actor's price per returned item on our tier (Apify Store pricing, checked 2026-10-05). Backup actors: not verified. */
  usdPerItem: number;
  input(q: { query: string; country: "US" | "IN"; maxItems: number }): Record<string, unknown>;
  map(item: Record<string, unknown>, company: string): JobPosting | null;
}

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);

export const APIFY_ACTORS: Record<ApifySource, ActorConfig> = {
  apify_indeed: {
    primary: "borderline~indeed-scraper",
    backup: "valig~indeed-jobs-scraper",
    dailyRunCap: 40,
    usdPerItem: 0.005, // pay per event: $0.005 per job
    // gods-i:scrapers/_actor_inputs.py:299 — the actor needs a LOWERCASE ISO country code.
    // Input schema (Apify Store, 2026-10-05): the date filter is `fromDays` ("1" | "3" | "7" | "14").
    input: (q) => ({ query: q.query, country: q.country.toLowerCase(), jobType: "fulltime", maxRows: Math.max(10, q.maxItems), fromDays: "14" }),
    map: (it, company) => job("apify_indeed", it, company, ["title", "positionName"], ["url", "jobUrl", "externalApplyLink"], ["description", "descriptionText"]),
  },
  apify_naukri: {
    primary: "muhammetakkurtt~naukri-job-scraper",
    backup: "automation-lab~naukri-scraper",
    dailyRunCap: 40,
    usdPerItem: 0.001, // $0.001 per standard job record (+ $0.001 per run start)
    // gods-i:scrapers/_actor_inputs.py:170-188 — `experience` is a single integer string; maxJobs minimum is 50.
    input: (q) => ({ keyword: q.query, experience: "8", maxJobs: Math.max(50, q.maxItems), freshness: "15" }),
    map: (it, company) => job("apify_naukri", it, company, ["title", "jobTitle"], ["jdURL", "url", "jobUrl"], ["jobDescription", "description"]),
  },
  apify_google_jobs: {
    primary: "johnvc~Google-Jobs-Scraper",
    backup: "gio21~google-jobs-scraper",
    dailyRunCap: 40,
    usdPerItem: 0.0045, // $0.045 per page of about 10 jobs (Bronze tier)
    // Input schema (Apify Store, 2026-10-05): max_pagination defaults to 0 = unlimited pages, so cap it explicitly.
    input: (q) => ({ query: q.query, country: q.country.toLowerCase(), num_results: q.maxItems, max_pagination: Math.max(1, Math.ceil(q.maxItems / 10)), posted_within: "30d" }),
    map: (it, company) => job("apify_google_jobs", it, company, ["title", "job_title"], ["apply_link", "share_link", "url", "link"], ["description", "job_description"]),
  },
};

function job(source: ApifySource, it: Record<string, unknown>, company: string, titleKeys: string[], urlKeys: string[], descKeys: string[]): JobPosting | null {
  const title = titleKeys.map((k) => str(it[k])).find(Boolean);
  const url = urlKeys.map((k) => str(it[k] ?? (Array.isArray(it.apply_options) ? (it.apply_options[0] as Record<string, unknown>)?.link : undefined))).find(Boolean);
  if (!title || !url || isLinkedInUrl(url)) return null; // D15: never keep LinkedIn listings, even via aggregators
  const location = str(it.location) ?? str(it.jobLocation);
  return {
    source,
    source_job_id: str(it.id) ?? str(it.jobId) ?? str(it.job_id),
    title,
    company: str(it.company) ?? str(it.companyName) ?? str(it.company_name) ?? company,
    url,
    location,
    country: null,
    remote: location ? /remote/i.test(location) : null,
    posted_at: str(it.postedAt) ?? str(it.datePosted) ?? str(it.posted_at),
    description: htmlToText(descKeys.map((k) => str(it[k])).find(Boolean) ?? ""),
  };
}

export interface RunCounter {
  /** Runs today for this source; increments and returns the new count. */
  increment(source: ApifySource): Promise<number>;
}

export class ApifyJobs {
  constructor(
    private readonly rt: AdapterRuntime,
    private readonly token: string | undefined, // NEEDS-KEY: APIFY_TOKEN
    private readonly counter: RunCounter,
    private readonly fetchImpl: Fetch = fetch,
  ) {}

  /** Primary actor, then backup on failure (D26). Returns [] when the daily cap is reached. */
  async search(source: ApifySource, q: { query: string; country: "US" | "IN"; maxItems: number; company: string }, ctx: CallContext): Promise<JobPosting[]> {
    const cfg = APIFY_ACTORS[source];
    return callVendor(this.rt, {
      vendor: "apify",
      operation: source,
      request: { source, query: q.query, country: q.country, maxItems: q.maxItems },
      ctx,
      requiredKey: { name: "APIFY_TOKEN", value: this.token },
      // D179: a restart within a day reuses the listings instead of paying for them again; an empty answer is not saved.
      cacheTtlHours: 24,
      cacheIf: (jobs) => jobs.length > 0,
      live: async () => {
        // Audit O2: at the cap nothing was searched, and the caller must be able to tell that from "no results".
        if ((await this.counter.increment(source)) > cfg.dailyRunCap) throw new VendorError(`${source}: daily run cap of ${cfg.dailyRunCap} reached; not searched`, "apify", "terminal");
        let items: Record<string, unknown>[];
        try {
          items = await this.run(cfg.primary, cfg.input(q));
        } catch {
          items = await this.run(cfg.backup, cfg.input(q));
        }
        const jobs = items.map((it) => cfg.map(it, q.company)).filter((j): j is JobPosting => j !== null);
        // Estimate from the primary actor's per-item price; the exact charge is on the Apify run (not read back yet).
        return { result: jobs, units: items.length, costUsd: items.length * cfg.usdPerItem };
      },
    });
  }

  private async run(actor: string, input: Record<string, unknown>): Promise<Record<string, unknown>[]> {
    if (!this.token) throw new NeedsKeyError("APIFY_TOKEN");
    const res = await this.fetchImpl(`https://api.apify.com/v2/acts/${actor}/run-sync-get-dataset-items?timeout=280`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${this.token}` },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(300_000),
    });
    if (!res.ok) throw new VendorError(`apify ${actor} HTTP ${res.status}`, "apify", classifyHttpStatus(res.status), res.status);
    const data = (await res.json()) as unknown;
    return Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
  }
}
