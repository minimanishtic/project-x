// Free official sources for research (D192): Wayback, SEC EDGAR, Hacker News, and a plain GET for the last page layer.
// Docs (accessed 2026-10-28):
//   Wayback availability: https://archive.org/help/wayback_api.php  GET https://archive.org/wayback/available?url=&timestamp=YYYYMMDD
//   Wayback CDX: https://github.com/internetarchive/wayback/tree/master/wayback-cdx-server
//     GET https://web.archive.org/cdx/search/cdx?url=&from=&to=&output=json&filter=statuscode:200&filter=mimetype:text/html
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

  /**
   * Closest Wayback snapshot to a date, or null. The CDX index first: the availability endpoint answered 429 to every
   * request from one IP for a whole run while CDX answered normally (Gong run, 2026-10-29). Availability is the fallback.
   */
  async wayback(url: string, date: string, ctx: CallContext): Promise<WaybackSnapshot | null> {
    const stamp = date.replaceAll("-", "").slice(0, 8);
    return callVendor(this.rt, {
      vendor: "wayback",
      operation: "available",
      request: { url, stamp, v: 2 },
      ctx,
      cacheTtlHours: 24 * 7,
      live: async () => {
        const snap = (ts: string, original = url) => ({ url: `https://web.archive.org/web/${ts}/${original}`, timestamp: ts, raw_url: `https://web.archive.org/web/${ts}id_/${original}` });
        const target = Date.parse(date);
        const from = new Date(target - 60 * 86_400_000).toISOString().slice(0, 10).replaceAll("-", "");
        const to = new Date(target + 60 * 86_400_000).toISOString().slice(0, 10).replaceAll("-", "");
        try {
          const r = await getText(this.fetchImpl, "wayback", `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(url)}&from=${from}&to=${to}&output=json&filter=statuscode:200&filter=mimetype:text/html&limit=200`);
          const rows = (r.text.trim() ? (JSON.parse(r.text) as string[][]) : []).slice(1);
          const at = (ts: string) => Date.parse(`${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)}`);
          const best = rows.filter((x) => x[1] && x[2]).sort((a, b) => Math.abs(at(a[1]!) - target) - Math.abs(at(b[1]!) - target))[0];
          if (best) return { result: snap(best[1]!, best[2]!), units: 1, costUsd: 0 };
        } catch {
          /* availability endpoint below */
        }
        const r = await getText(this.fetchImpl, "wayback", `https://archive.org/wayback/available?url=${encodeURIComponent(url)}&timestamp=${stamp}`);
        const body = JSON.parse(r.text) as { archived_snapshots?: { closest?: { url?: string; timestamp?: string; available?: boolean } } };
        const c = body.archived_snapshots?.closest;
        const result = c?.available && c.url && c.timestamp ? { url: c.url, timestamp: c.timestamp, raw_url: `https://web.archive.org/web/${c.timestamp}id_/${url}` } : null;
        return { result, units: 1, costUsd: 0 };
      },
    });
  }

  /**
   * Recent SEC filings for a company name. Public companies are found through the ticker list; private companies
   * through EDGAR full-text search on Form D (undocumented endpoint used by efts.sec.gov search, 2026-10-28 test:
   * Databricks, Inc., CIK 0001587468). Form D amounts (offering, sold, first sale) are read from the filing XML.
   */
  async secFilings(companyName: string, ctx: CallContext, sinceIso: string): Promise<SecFiling[]> {
    return callVendor(this.rt, {
      vendor: "sec",
      operation: "filings",
      request: { companyName, sinceIso, v: 2 },
      ctx,
      requiredKey: { name: "SEC_USER_AGENT", value: this.secUserAgent },
      cacheTtlHours: 24,
      live: async () => {
        const headers = { "user-agent": this.secUserAgent!, accept: "application/json" };
        const want = normaliseName(companyName);
        const tickers = JSON.parse((await getText(this.fetchImpl, "sec", "https://www.sec.gov/files/company_tickers.json", headers)).text) as Record<string, { cik_str: number; ticker: string; title: string }>;
        let cikNum: number | null = Object.values(tickers).find((t) => normaliseName(t.title) === want)?.cik_str ?? null;
        let requests = 1;
        if (cikNum === null) {
          const fts = JSON.parse((await getText(this.fetchImpl, "sec", `https://efts.sec.gov/LATEST/search-index?q=${encodeURIComponent(`"${companyName}"`)}&forms=D`, headers)).text) as {
            hits?: { hits?: { _source?: { display_names?: string[] } }[] };
          };
          requests++;
          for (const h of fts.hits?.hits ?? []) {
            for (const d of h._source?.display_names ?? []) {
              const m = /^(.*?)\s*\(CIK (\d+)\)/.exec(d);
              if (m && normaliseName(m[1]!) === want) cikNum = Number(m[2]);
            }
            if (cikNum !== null) break;
          }
        }
        if (cikNum === null) return { result: [], units: requests, costUsd: 0 };
        const cik = String(cikNum).padStart(10, "0");
        const sub = JSON.parse((await getText(this.fetchImpl, "sec", `https://data.sec.gov/submissions/CIK${cik}.json`, headers)).text) as {
          filings?: { recent?: { form: string[]; filingDate: string[]; accessionNumber: string[]; primaryDocument: string[]; primaryDocDescription?: string[] } };
        };
        requests++;
        const r = sub.filings?.recent;
        const out: SecFiling[] = [];
        for (let i = 0; r && i < r.form.length && out.length < 12; i++) {
          if (!["10-K", "10-Q", "8-K", "S-1", "20-F", "6-K", "424B4", "D", "D/A"].includes(r.form[i]!) || r.filingDate[i]! < sinceIso) continue;
          const acc = r.accessionNumber[i]!.replaceAll("-", "");
          const url = `https://www.sec.gov/Archives/edgar/data/${cikNum}/${acc}/${r.primaryDocument[i]}`;
          let description = r.primaryDocDescription?.[i] ?? null;
          if (r.form[i]!.startsWith("D") && /\.xml$/i.test(r.primaryDocument[i]!)) {
            // primaryDocument is the styled view (xslFormDX01/primary_doc.xml); the raw XML sits one folder up.
            const raw = `https://www.sec.gov/Archives/edgar/data/${cikNum}/${acc}/${r.primaryDocument[i]!.replace(/^xsl[^/]*\//, "")}`;
            const xml = (await getText(this.fetchImpl, "sec", raw, headers).catch(() => null))?.text ?? "";
            requests++;
            description = formDSummary(xml) ?? description;
          }
          out.push({ form: r.form[i]!, filed: r.filingDate[i]!, url, description });
        }
        return { result: out, units: requests, costUsd: 0 };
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
    .replace(/\b(inc|incorporated|corp|corporation|co|ltd|llc|plc|the)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Offering facts from a Form D XML: total offering, amount sold, first sale date, industry group. */
export function formDSummary(xml: string): string | null {
  const tag = (t: string) => new RegExp(`<${t}>\\s*([^<]+?)\\s*</${t}>`).exec(xml)?.[1] ?? null;
  const offering = tag("totalOfferingAmount");
  const sold = tag("totalAmountSold");
  const first = /<dateOfFirstSale>\s*<value>\s*([^<]+?)\s*<\/value>/.exec(xml)?.[1] ?? null;
  const industry = tag("industryGroupType");
  const money = (v: string | null) => (v === null ? "?" : /^\d+$/.test(v) ? `$${Number(v).toLocaleString("en-US")}` : v);
  if (!offering && !sold) return null;
  return `Form D: total offering ${money(offering)}, amount sold ${money(sold)}${first ? `, first sale ${first}` : ""}${industry ? `, industry ${industry}` : ""}`;
}
