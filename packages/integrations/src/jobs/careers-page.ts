// Careers page fallback (D14): fetch the page as data, keep same-site links that look like job postings.
import { callVendor, type AdapterRuntime, type CallContext } from "../base/call";
import { classifyHttpStatus, VendorError } from "../base/errors";
import { htmlToText, isLinkedInUrl, type JobPosting } from "./types";
import type { Fetch } from "./ats";

const JOB_PATH = /\/(jobs?|careers?|positions?|openings?|vacanc(?:y|ies)|roles?)\//i;

export class CareersPage {
  constructor(
    private readonly rt: AdapterRuntime,
    private readonly fetchImpl: Fetch = fetch,
  ) {}

  /** Returns the raw HTML (for ATS detection) and job-looking links (titles only; no descriptions). */
  async read(careersUrl: string, company: string, ctx: CallContext): Promise<{ html: string; jobs: JobPosting[] }> {
    return callVendor(this.rt, {
      vendor: "careers_page",
      operation: "read",
      request: { careersUrl },
      ctx,
      live: async () => {
        let res: Response;
        try {
          res = await this.fetchImpl(careersUrl, { headers: { "user-agent": "Mozilla/5.0 (compatible; job-research)" }, signal: AbortSignal.timeout(20_000) });
        } catch (e) {
          throw new VendorError(`careers page failed: ${e instanceof Error ? e.message : e}`, "careers_page", "retryable");
        }
        if (!res.ok) throw new VendorError(`careers page HTTP ${res.status}`, "careers_page", classifyHttpStatus(res.status), res.status);
        const html = (await res.text()).slice(0, 2_000_000);
        return { result: { html, jobs: extractJobLinks(html, careersUrl, company) }, units: 1, costUsd: 0 };
      },
    });
  }
}

export function extractJobLinks(html: string, baseUrl: string, company: string): JobPosting[] {
  const base = new URL(baseUrl);
  const out = new Map<string, JobPosting>();
  for (const m of html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let url: URL;
    try {
      url = new URL(m[1]!, base);
    } catch {
      continue;
    }
    const title = htmlToText(m[2]!).replace(/\s+/g, " ").trim();
    if (title.length < 5 || title.length > 100) continue;
    if (isLinkedInUrl(url.href)) continue; // D15
    if (url.hostname !== base.hostname || !JOB_PATH.test(url.pathname) || url.pathname === base.pathname) continue;
    out.set(url.href, {
      source: "careers_page",
      source_job_id: null,
      title,
      company,
      url: url.href,
      location: null,
      country: null,
      remote: /remote/i.test(title) || null,
      posted_at: null,
      description: "",
    });
  }
  return [...out.values()];
}
