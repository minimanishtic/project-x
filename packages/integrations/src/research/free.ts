// Free official sources for research (D192): Wayback, SEC EDGAR, Hacker News, and a plain GET for the last page layer.
// Docs (accessed 2026-10-28):
//   Wayback availability: https://archive.org/help/wayback_api.php  GET https://archive.org/wayback/available?url=&timestamp=YYYYMMDD
//   EDGAR: https://www.sec.gov/search-filings/edgar-application-programming-interfaces
//     GET https://www.sec.gov/files/company_tickers.json ; GET https://data.sec.gov/submissions/CIK##########.json
//     Fair access: at most 10 requests per second and a User-Agent naming the requester with a contact address.
//   Hacker News (Algolia): https://hn.algolia.com/api  GET https://hn.algolia.com/api/v1/search_by_date?query=&tags=&numericFilters=
import { callVendor, type AdapterRuntime, type CallContext } from "../base/call";
import { classifyHttpStatus, VendorError } from "../base/errors";
import { htmlToText } from "../jobs/types";
import type { Fetch } from "./apify";

const UA = "ProjectX-research/0.1 (job-search research; respects robots and rate limits)";

async function getText(fetchImpl: Fetch, vendor: string, url: string, headers: Record<string, string> = {}): Promise<{ status: number; text: string; contentType: string }> {
  let res: Response;
  try {
    res = await fetchImpl(url, { headers: { "user-agent": UA, ...headers }, signal: AbortSignal.timeout(30_000), redirect: "follow" });
  } catch (e) {
    throw new VendorError(`${vendor} fetch failed: ${e instanceof Error ? e.message : e}`, vendor, "retryable");
  }
  if (!res.ok) throw new VendorError(`${vendor} HTTP ${res.status}`, vendor, classifyHttpStatus(res.status), res.status);
  return { status: res.status, text: (await res.text()).slice(0, 3_000_000), contentType: res.headers.get("content-type") ?? "" };
}

export interface WaybackSnapshot {
  url: string;
  timestamp: string; // YYYYMMDDhhmmss
  /** Raw archived page (id_ form, without the Wayback toolbar). */
  raw_url: string;
}

export interface SecFiling {
  form: string;
  filed: string;
  url: string;
  description: string | null;
}

export interface HnHit {
  url: string;
  title: string | null;
  text: string;
  created_at: string;
  points: number | null;
}

export class FreeSources {
  constructor(
    private readonly rt: AdapterRuntime,
    private readonly secUserAgent: string | undefined, // NEEDS-KEY: SEC_USER_AGENT (name and contact address, SEC fair access)
    private readonly fetchImpl: Fetch = fetch,
  ) {}

  /** Closest Wayback snapshot to a date, or null. */
  async wayback(url: string, date: string, ctx: CallContext): Promise<WaybackSnapshot | null> {
    const stamp = date.replaceAll("-", "").slice(0, 8);
    return callVendor(this.rt, {
      vendor: "wayback",
      operation: "available",
      request: { url, stamp },
      ctx,
      cacheTtlHours: 24 * 7,
      live: async () => {
        const r = await getText(this.fetchImpl, "wayback", `https://archive.org/wayback/available?url=${encodeURIComponent(url)}&timestamp=${stamp}`);
        const body = JSON.parse(r.text) as { archived_snapshots?: { closest?: { url?: string; timestamp?: string; available?: boolean } } };
        const c = body.archived_snapshots?.closest;
        const result = c?.available && c.url && c.timestamp ? { url: c.url, timestamp: c.timestamp, raw_url: `https://web.archive.org/web/${c.timestamp}id_/${url}` } : null;
        return { result, units: 1, costUsd: 0 };
      },
    });
  }

  /** Recent SEC filings for a company name, or [] for private companies (no ticker match). */
  async secFilings(companyName: string, ctx: CallContext, sinceIso: string): Promise<SecFiling[]> {
    return callVendor(this.rt, {
      vendor: "sec",
      operation: "filings",
      request: { companyName, sinceIso },
      ctx,
      requiredKey: { name: "SEC_USER_AGENT", value: this.secUserAgent },
      cacheTtlHours: 24,
      live: async () => {
        const headers = { "user-agent": this.secUserAgent!, accept: "application/json" };
        const tickers = JSON.parse((await getText(this.fetchImpl, "sec", "https://www.sec.gov/files/company_tickers.json", headers)).text) as Record<string, { cik_str: number; ticker: string; title: string }>;
        const want = normaliseName(companyName);
        const hit = Object.values(tickers).find((t) => normaliseName(t.title) === want);
        if (!hit) return { result: [], units: 1, costUsd: 0 };
        const cik = String(hit.cik_str).padStart(10, "0");
        const sub = JSON.parse((await getText(this.fetchImpl, "sec", `https://data.sec.gov/submissions/CIK${cik}.json`, headers)).text) as {
          filings?: { recent?: { form: string[]; filingDate: string[]; accessionNumber: string[]; primaryDocument: string[]; primaryDocDescription?: string[] } };
        };
        const r = sub.filings?.recent;
        const out: SecFiling[] = [];
        for (let i = 0; r && i < r.form.length; i++) {
          if (!["10-K", "10-Q", "8-K", "S-1", "20-F", "6-K", "424B4"].includes(r.form[i]!) || r.filingDate[i]! < sinceIso) continue;
          const acc = r.accessionNumber[i]!.replaceAll("-", "");
          out.push({ form: r.form[i]!, filed: r.filingDate[i]!, url: `https://www.sec.gov/Archives/edgar/data/${hit.cik_str}/${acc}/${r.primaryDocument[i]}`, description: r.primaryDocDescription?.[i] ?? null });
        }
        return { result: out.slice(0, 12), units: 2, costUsd: 0 };
      },
    });
  }

  /** Hacker News stories and comments mentioning the company since a date. */
  async hackerNews(query: string, sinceIso: string, ctx: CallContext): Promise<HnHit[]> {
    return callVendor(this.rt, {
      vendor: "hn_algolia",
      operation: "search_by_date",
      request: { query, sinceIso },
      ctx,
      cacheTtlHours: 24,
      live: async () => {
        const since = Math.floor(Date.parse(sinceIso) / 1000);
        const url = `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(`"${query}"`)}&tags=(story,comment)&numericFilters=created_at_i>${since}&hitsPerPage=30`;
        const body = JSON.parse((await getText(this.fetchImpl, "hn_algolia", url)).text) as {
          hits: { objectID: string; title?: string | null; story_title?: string | null; comment_text?: string | null; story_text?: string | null; created_at: string; points?: number | null }[];
        };
        // Author names are not kept (incidental people, D190).
        const hits = body.hits.map((h) => ({
          url: `https://news.ycombinator.com/item?id=${h.objectID}`,
          title: h.title ?? h.story_title ?? null,
          text: htmlToText(h.comment_text ?? h.story_text ?? h.title ?? ""),
          created_at: h.created_at,
          points: h.points ?? null,
        }));
        return { result: hits, units: 1, costUsd: 0 };
      },
    });
  }

  /** Last page layer: a plain GET with an honest user agent. A block (403, captcha) is an empty result, never worked around. */
  async plainGet(url: string, ctx: CallContext): Promise<{ url: string; text: string } | null> {
    return callVendor(this.rt, {
      vendor: "web",
      operation: "plain_get",
      request: { url },
      ctx,
      cacheTtlHours: 24,
      live: async () => {
        try {
          const r = await getText(this.fetchImpl, "web", url);
          const text = /html/i.test(r.contentType) ? htmlToText(r.text) : r.text;
          return { result: { url, text }, units: 1, costUsd: 0 };
        } catch (e) {
          if (e instanceof VendorError && e.errorClass === "terminal") return { result: null, units: 1, costUsd: 0 };
          throw e;
        }
      },
    });
  }

  /** Page URLs from the site's sitemap (first sitemap file only), filtered by a path pattern. */
  async sitemapUrls(domain: string, pattern: RegExp, ctx: CallContext, limit = 20): Promise<string[]> {
    const got = await this.plainGet(`https://${domain}/sitemap.xml`, ctx).catch(() => null);
    if (!got) return [];
    const locs = [...got.text.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]!);
    return locs.filter((u) => pattern.test(u)).slice(0, limit);
  }
}

/** Company name compared without legal suffixes and punctuation ("Databricks, Inc." = "databricks"). */
export function normaliseName(s: string): string {
  return s
    .toLowerCase()
    .replace(/[.,]/g, " ")
    .replace(/\b(inc|incorporated|corp|corporation|co|ltd|llc|plc|holdings|group|the)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
