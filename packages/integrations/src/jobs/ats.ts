// Public ATS job board feeds (D14). Keyless GET endpoints, read from the official docs (accessed 2026-10-04):
//   Greenhouse: https://docs.greenhouse.io/job-board.html  GET https://boards-api.greenhouse.io/v1/boards/{token}/jobs?content=true
//   Lever:      https://github.com/lever/postings-api        GET https://api.lever.co/v0/postings/{site}?mode=json (EU: api.eu.lever.co)
//   Ashby:      https://developers.ashbyhq.com/docs/public-job-posting-api
//               GET https://api.ashbyhq.com/posting-api/job-board/{board}?includeCompensation=false
import { z } from "zod";
import { callVendor, type AdapterRuntime, type CallContext } from "../base/call";
import { classifyHttpStatus, VendorError } from "../base/errors";
import { htmlToText, type JobPosting } from "./types";

export type AtsProvider = "greenhouse" | "lever" | "ashby";
export type Fetch = typeof fetch;

async function getJson(fetchImpl: Fetch, vendor: string, url: string): Promise<unknown> {
  let res: Response;
  try {
    res = await fetchImpl(url, { headers: { accept: "application/json" }, signal: AbortSignal.timeout(20_000) });
  } catch (e) {
    throw new VendorError(`${vendor} request failed: ${e instanceof Error ? e.message : e}`, vendor, "retryable");
  }
  if (res.status === 404) return null; // board does not exist: not an error, just no feed
  if (!res.ok) throw new VendorError(`${vendor} HTTP ${res.status}`, vendor, classifyHttpStatus(res.status), res.status);
  return res.json();
}

const GreenhouseJob = z.object({
      id: z.union([z.number(), z.string()]),
      title: z.string(),
      updated_at: z.string().nullish(),
      first_published: z.string().nullish(),
      absolute_url: z.string(),
      location: z.object({ name: z.string().nullish() }).nullish(),
      content: z.string().nullish(),
    });

const LeverJob = z.object({
    id: z.string(),
    text: z.string(),
    hostedUrl: z.string(),
    createdAt: z.number().nullish(),
    country: z.string().nullish(),
    workplaceType: z.string().nullish(),
    descriptionPlain: z.string().nullish(),
    categories: z.object({ location: z.string().nullish() }).nullish(),
  });

const AshbyJob = z.object({
      id: z.string().nullish(),
      title: z.string(),
      location: z.string().nullish(),
      isRemote: z.boolean().nullish(),
      workplaceType: z.string().nullish(),
      descriptionPlain: z.string().nullish(),
      publishedAt: z.string().nullish(),
      jobUrl: z.string(),
      address: z.object({ postalAddress: z.object({ addressCountry: z.string().nullish() }).nullish() }).nullish(),
    });

/**
 * D181: each posting is checked on its own; one malformed posting is skipped instead of failing the whole feed.
 * A feed that is not a list at all is still an error.
 */
function validItems<S extends z.ZodType>(schema: S, list: unknown, vendor: string): z.infer<S>[] {
  if (!Array.isArray(list)) throw new VendorError(`${vendor} feed is not a list`, vendor, "terminal");
  return list.flatMap((item) => {
    const r = schema.safeParse(item);
    return r.success ? [r.data] : [];
  });
}

export class AtsFeeds {
  constructor(
    private readonly rt: AdapterRuntime,
    private readonly fetchImpl: Fetch = fetch,
  ) {}

  async jobs(provider: AtsProvider, slug: string, company: string, ctx: CallContext, opts: { leverRegion?: "global" | "eu" } = {}): Promise<JobPosting[]> {
    return callVendor(this.rt, {
      vendor: provider,
      operation: "list_jobs",
      request: { provider, slug, region: opts.leverRegion ?? "global" },
      ctx,
      live: async () => {
        const jobs = await this.fetchLive(provider, slug, company, opts.leverRegion ?? "global");
        return { result: jobs, units: jobs.length, costUsd: 0 };
      },
    });
  }

  private async fetchLive(provider: AtsProvider, slug: string, company: string, region: "global" | "eu"): Promise<JobPosting[]> {
    const s = encodeURIComponent(slug);
    if (provider === "greenhouse") {
      const raw = await getJson(this.fetchImpl, provider, `https://boards-api.greenhouse.io/v1/boards/${s}/jobs?content=true`);
      if (!raw) return [];
      return validItems(GreenhouseJob, (raw as { jobs?: unknown })?.jobs, "greenhouse").map((j) => ({
        source: "greenhouse",
        source_job_id: String(j.id),
        title: j.title,
        company,
        url: j.absolute_url,
        location: j.location?.name ?? null,
        country: null,
        remote: j.location?.name ? /remote/i.test(j.location.name) : null,
        posted_at: j.first_published ?? j.updated_at ?? null,
        description: htmlToText(j.content ?? ""),
      }));
    }
    if (provider === "lever") {
      const host = region === "eu" ? "api.eu.lever.co" : "api.lever.co";
      const raw = await getJson(this.fetchImpl, provider, `https://${host}/v0/postings/${s}?mode=json`);
      if (!raw) return [];
      return validItems(LeverJob, raw, "lever").map((j) => ({
        source: "lever",
        source_job_id: j.id,
        title: j.text,
        company,
        url: j.hostedUrl,
        location: j.categories?.location ?? null,
        country: j.country ?? null,
        remote: j.workplaceType ? j.workplaceType === "remote" : null,
        posted_at: j.createdAt ? new Date(j.createdAt).toISOString() : null,
        description: j.descriptionPlain ?? "",
      }));
    }
    const raw = await getJson(this.fetchImpl, provider, `https://api.ashbyhq.com/posting-api/job-board/${s}?includeCompensation=false`);
    if (!raw) return [];
    return validItems(AshbyJob, (raw as { jobs?: unknown })?.jobs, "ashby").map((j) => ({
      source: "ashby",
      // Ashby's docs do not list a job id; the job URL is stable and unique.
      source_job_id: j.id ?? j.jobUrl,
      title: j.title,
      company,
      url: j.jobUrl,
      location: j.location ?? null,
      country: j.address?.postalAddress?.addressCountry ?? null,
      remote: j.isRemote ?? (j.workplaceType ? /remote/i.test(j.workplaceType) : null),
      posted_at: j.publishedAt ?? null,
      description: j.descriptionPlain ?? "",
    }));
  }
}

/** Detects the ATS from a careers page URL or its HTML (links and embeds). */
export function detectAts(careersUrl: string | null, html: string | null): { provider: AtsProvider; slug: string } | null {
  const hay = `${careersUrl ?? ""}\n${html ?? ""}`;
  const patterns: [AtsProvider, RegExp][] = [
    ["greenhouse", /(?:job-boards|boards)(?:\.eu)?\.greenhouse\.io\/(?:embed\/job_board(?:\/js)?\?for=)?([a-z0-9_-]+)/i],
    ["greenhouse", /boards-api\.greenhouse\.io\/v1\/boards\/([a-z0-9_-]+)/i],
    ["lever", /jobs(?:\.eu)?\.lever\.co\/([a-z0-9_.-]+)/i],
    ["ashby", /jobs\.ashbyhq\.com\/([a-z0-9_.%-]+)/i],
    ["ashby", /api\.ashbyhq\.com\/posting-api\/job-board\/([a-z0-9_.%-]+)/i],
  ];
  for (const [provider, re] of patterns) {
    const m = re.exec(hay);
    if (m?.[1] && !["embed", "v1"].includes(m[1].toLowerCase())) return { provider, slug: decodeURIComponent(m[1]) };
  }
  return null;
}
