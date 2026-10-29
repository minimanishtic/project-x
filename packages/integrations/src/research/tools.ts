// Research tools (docs/research/research-tools-2026-10-28.md). Each function returns a ToolCall for runNeed.
// Actor ids and inputs are the ones tested on Vanta on 2026-10-28 (inputs saved with the test samples); output field
// names are read defensively because actors change them. Personal fields of incidental people are dropped here (D190).
import type { CallContext } from "../base/call";
import type { EvidenceItem, EvidenceKind } from "@app/schemas";
import type { ApifyActorRunner } from "./apify";
import type { FreeSources } from "./free";
import type { ToolCall, ToolOutcome } from "./layers";
import { dropPersonalFields, scrubText } from "./scrub";

type Item = Record<string, unknown>;

/** Reads a value by dotted path from nested objects, or from a flattened key with the same name. */
export function get(it: Item, path: string): unknown {
  if (path in it) return it[path];
  let cur: unknown = it;
  for (const p of path.split(".")) {
    if (cur && typeof cur === "object" && p in (cur as Item)) cur = (cur as Item)[p];
    else return undefined;
  }
  return cur;
}

export function str(it: Item, ...paths: string[]): string | null {
  for (const p of paths) {
    const v = get(it, p);
    if (typeof v === "string" && v.trim() && v !== "None" && v !== "null") return v.trim();
    if (typeof v === "number") return String(v);
  }
  return null;
}

/** Any date the tools return (ISO, "2026-10-27 10:00", "December 17, 2025", X's "Tue Oct 27 19:00:11 +0000 2026") to YYYY-MM-DD. */
export function toDay(v: unknown): string | null {
  if (typeof v === "number") return new Date(v > 1e12 ? v : v * 1000).toISOString().slice(0, 10);
  if (typeof v !== "string" || !v.trim()) return null;
  const s = v.trim();
  const iso = /^\d{4}-\d{2}-\d{2}/.exec(s);
  if (iso) return iso[0];
  const t = Date.parse(s);
  if (Number.isNaN(t)) return null;
  // A date without a time ("December 17, 2025") parses as local midnight; read it back in local time, not UTC.
  if (!/\d{1,2}:\d{2}/.test(s)) {
    const d = new Date(t);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  return new Date(t).toISOString().slice(0, 10);
}

/** Markdown without image tags and link targets, so pricing tables of logos do not count as text (Vanta test). */
export function cleanMarkdown(md: string): string {
  return md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export interface ToolEnv {
  apify: ApifyActorRunner;
  free: FreeSources;
  ctx: CallContext;
  /** YYYY-MM-DD. */
  today: string;
}

function evidence(need: string, tool: string, kind: EvidenceKind, today: string, f: Partial<EvidenceItem> & { url: string; text: string }): EvidenceItem | null {
  if (!/^https?:\/\/\S+\.\S+/.test(f.url) || !f.text.trim()) return null;
  return { need, tool, kind, url: f.url, observed_at: f.observed_at ?? null, fetched_at: today, title: f.title ?? null, text: f.text.slice(0, 12_000), meta: f.meta ?? {} };
}

async function actor(env: ToolEnv, actorId: string, input: Item, maxItems: number, map: (it: Item) => EvidenceItem | null, incidental = true): Promise<ToolOutcome> {
  const r = await env.apify.run(actorId, input, { maxItems }, env.ctx);
  if (r.status === "SKIPPED_BUDGET") return { items: [], returned: 0, costUsd: 0, skipped: "research spend cap reached" };
  const raw = incidental ? r.items.map((it) => dropPersonalFields(it)) : r.items;
  const items = raw.map(map).filter((x): x is EvidenceItem => x !== null);
  return { items, returned: r.items.length, costUsd: r.costUsd };
}

const daysAgo = (today: string, days: number) => new Date(Date.parse(today) - days * 86_400_000).toISOString().slice(0, 10);

// ---------- Pages ----------

export function webFetch(env: ToolEnv, need: string, url: string, kind: EvidenceKind = "page"): ToolCall {
  const tool = "apify/web-fetch";
  return {
    tool,
    run: () =>
      actor(env, tool, { url, formats: ["markdown"] }, 1, (it) =>
        evidence(need, tool, kind, env.today, { url: str(it, "url") ?? url, text: cleanMarkdown(str(it, "markdown", "text") ?? ""), title: str(it, "title", "metadata.title") }),
      ),
  };
}

export function crawl(env: ToolEnv, need: string, startUrl: string, maxPages = 5): ToolCall {
  const tool = "apify/website-content-crawler";
  return {
    tool,
    run: () =>
      actor(
        env,
        tool,
        { startUrls: [{ url: startUrl }], crawlerType: "cheerio", maxCrawlPages: maxPages, maxResults: maxPages, maxCrawlDepth: 1, useSitemaps: false, saveMarkdown: true, proxyConfiguration: { useApifyProxy: true } },
        maxPages,
        (it) =>
          evidence(need, tool, "page", env.today, {
            url: str(it, "url") ?? startUrl,
            text: cleanMarkdown(str(it, "markdown", "text") ?? ""),
            title: str(it, "title", "metadata.title"),
            observed_at: toDay(str(it, "metadata.datePublished", "lastModified")),
          }),
      ),
  };
}

export function plainGet(env: ToolEnv, need: string, url: string): ToolCall {
  const tool = "code:plain-get";
  return {
    tool,
    run: async () => {
      const r = await env.free.plainGet(url, env.ctx);
      const it = r ? evidence(need, tool, "page", env.today, { url, text: r.text }) : null;
      return { items: it ? [it] : [], returned: r ? 1 : 0, costUsd: 0 };
    },
  };
}

export function wayback(env: ToolEnv, need: string, url: string, monthsAgo: number): ToolCall {
  const tool = "code:wayback";
  return {
    tool,
    run: async () => {
      const snap = await env.free.wayback(url, daysAgo(env.today, monthsAgo * 30), env.ctx);
      if (!snap) return { items: [], returned: 0, costUsd: 0 };
      const page = await webFetch(env, need, snap.raw_url, "snapshot").run();
      const day = `${snap.timestamp.slice(0, 4)}-${snap.timestamp.slice(4, 6)}-${snap.timestamp.slice(6, 8)}`;
      const items = page.items.map((i) => ({ ...i, url: snap.url, observed_at: day, title: `${url} as archived ${day}`, meta: { archived_url: url } }));
      return { items, returned: page.returned, costUsd: page.costUsd };
    },
  };
}

// ---------- Search ----------

export interface SearchOpts {
  afterDays?: number;
  perQuery?: number;
}

export function googleSearch(env: ToolEnv, need: string, queries: string[], opts: SearchOpts = {}): ToolCall {
  const tool = "apify/google-search-scraper";
  return {
    tool,
    run: async () => {
      const input: Item = { queries: queries.join("\n"), maxPagesPerQuery: 1, countryCode: "us", saveHtmlToKeyValueStore: false };
      if (opts.afterDays) input.afterDate = `${opts.afterDays} days`;
      const r = await env.apify.run(tool, input, { maxItems: queries.length }, env.ctx);
      if (r.status === "SKIPPED_BUDGET") return { items: [], returned: 0, costUsd: 0, skipped: "research spend cap reached" };
      const items: EvidenceItem[] = [];
      let returned = 0;
      for (const page of r.items) {
        const organic = (get(page, "organicResults") as Item[] | undefined) ?? [];
        returned += organic.length;
        for (const o of organic.slice(0, opts.perQuery ?? 10)) {
          const e = evidence(need, tool, "search_result", env.today, {
            url: str(o, "url") ?? "",
            title: str(o, "title"),
            text: str(o, "description") ?? "",
            // Google's date can be a crawl date (2026-10-28 test); the page's own date wins when the page is read.
            meta: { query: str(page, "searchQuery.term"), google_date: toDay(str(o, "date")) },
          });
          if (e) items.push(e);
        }
      }
      return { items, returned, costUsd: r.costUsd };
    },
  };
}

// ---------- Ads ----------

export function linkedinAds(env: ToolEnv, need: string, companyUrl: string): ToolCall {
  const tool = "silva95gustavo/linkedin-ad-library-scraper";
  return {
    tool,
    run: () =>
      actor(env, tool, { startUrls: [{ url: companyUrl }], resultsLimit: 15, skipDetails: false }, 15, (it) =>
        evidence(need, tool, "ad", env.today, {
          url: str(it, "adLibraryUrl") ?? "",
          title: str(it, "headline"),
          text: [str(it, "headline"), str(it, "body")].filter(Boolean).join("\n"),
          observed_at: toDay(str(it, "firstShownAt", "availability.start")),
          meta: { format: str(it, "format"), cta: Array.isArray(get(it, "ctas")) ? (get(it, "ctas") as string[]).join(", ") : str(it, "ctas"), landing_url: str(it, "clickUrl"), last_shown: toDay(str(it, "lastShownAt", "availability.end")) },
        }),
      ),
  };
}

/** Fallback: memo23 with the numeric company id from the LinkedIn company URL list (never its name search). */
export function linkedinAdsById(env: ToolEnv, need: string, companyId: string): ToolCall {
  const tool = "memo23/linkedin-ads-scraper";
  return {
    tool,
    run: () =>
      actor(env, tool, { startUrls: [`https://www.linkedin.com/ad-library/search?companyIds=${companyId}`], maxItems: 15, maxItemsPerSearch: 15, scrapeAdDetails: true }, 15, (it) =>
        evidence(need, tool, "ad", env.today, {
          url: str(it, "adLibraryUrl") ?? "",
          title: null, // memo23 headline can be image alt text describing a person
          text: str(it, "body") ?? "",
          observed_at: toDay(str(it, "firstShownAt")),
          meta: { format: str(it, "format"), landing_url: str(it, "clickUrl"), last_shown: toDay(str(it, "lastShownAt")), days_running: str(it, "daysRunning") },
        }),
      ),
  };
}

export function googleAds(env: ToolEnv, need: string, domain: string): ToolCall {
  const tool = "scrapesage/google-ads-transparency-scraper";
  return {
    tool,
    run: () =>
      actor(env, tool, { domains: [domain], region: "US", resultType: "ads", maxAdsPerSearch: 15, includeDetails: false }, 15, (it) => {
        // Image creatives only: the item says that the company advertises and for how long, not what the ad says.
        const first = toDay(str(it, "firstShown"));
        const last = toDay(str(it, "lastShown"));
        return evidence(need, tool, "ad", env.today, {
          url: str(it, "adUrl") ?? "",
          text: `Google ad (${str(it, "format") ?? "unknown format"}) by ${str(it, "advertiserName") ?? domain}, shown ${first ?? "?"} to ${last ?? "?"} (${str(it, "shownForDays") ?? "?"} days) in ${str(it, "region") ?? "US"}. Ad text not available (image creative).`,
          observed_at: first,
          meta: { last_shown: last, days: str(it, "shownForDays") },
        });
      }),
  };
}

export function googleAdsFallback(env: ToolEnv, need: string, domain: string): ToolCall {
  const tool = "silva95gustavo/google-ads-scraper";
  return {
    tool,
    run: () =>
      actor(env, tool, { startUrls: [{ url: `https://adstransparency.google.com/?region=US&domain=${domain}` }], resultsLimit: 15, skipDetails: false }, 15, (it) => {
        const first = toDay(str(it, "firstShown"));
        return evidence(need, tool, "ad", env.today, {
          url: str(it, "adLibraryUrl") ?? "",
          text: `Google ad (${str(it, "format") ?? "unknown format"}) by ${str(it, "advertiserName") ?? domain}, first shown ${first ?? "?"}, last shown ${toDay(str(it, "lastShown")) ?? "?"} (${str(it, "numServedDays") ?? "?"} days). Ad text not available (image creative).`,
          observed_at: first,
        });
      }),
  };
}

function metaAd(need: string, tool: string, today: string, it: Item): EvidenceItem | null {
  const cards = (get(it, "snapshot.cards") as Item[] | undefined) ?? [];
  // Dynamic ads carry template text ("{{product.brand}}") in the body; the real copy is in the cards (2026-10-28 run).
  const real = (v: string | null) => (v && !/\{\{[^}]+\}\}/.test(v) ? v : null);
  const body = real(str(it, "snapshot.body.text")) ?? (cards[0] ? real(str(cards[0], "body")) : null) ?? "";
  const title = real(str(it, "snapshot.title")) ?? (cards[0] ? real(str(cards[0], "title")) : null);
  const id = str(it, "adArchiveId", "ad_archive_id");
  return evidence(need, tool, "ad", today, {
    url: str(it, "ad_library_url") ?? (id ? `https://www.facebook.com/ads/library/?id=${id}` : ""),
    title,
    text: [title, body].filter(Boolean).join("\n"),
    observed_at: toDay(str(it, "startDateFormatted", "start_date_formatted")),
    meta: { cta: str(it, "snapshot.ctaText", "snapshot.cta_text"), landing_url: str(it, "snapshot.linkUrl", "snapshot.link_url"), active: str(it, "isActive", "is_active") },
  });
}

export function metaAds(env: ToolEnv, need: string, domain: string): ToolCall {
  const tool = "curious_coder/facebook-ads-library-scraper";
  const url = `https://www.facebook.com/ads/library/?active_status=all&ad_type=all&country=US&q=%22${encodeURIComponent(domain)}%22&search_type=keyword_exact_phrase&media_type=all`;
  // The actor refuses fewer than 10 results (2026-10-28 test).
  return { tool, run: () => actor(env, tool, { urls: [{ url }], limitPerSource: 10, count: 10, scrapeAdDetails: false }, 10, (it) => metaAd(need, tool, env.today, it)) };
}

export function metaAdsByPage(env: ToolEnv, need: string, pageUrl: string): ToolCall {
  const tool = "apify/facebook-ads-scraper";
  // Not verified with a page URL (the test used the ad library URL with a page id).
  return { tool, run: () => actor(env, tool, { startUrls: [{ url: pageUrl }], resultsLimit: 10, isDetailsPerAd: false, includeAboutPage: false }, 10, (it) => metaAd(need, tool, env.today, it)) };
}

// ---------- Reviews ----------

function reviewText(parts: (string | null)[]): string {
  return scrubText(parts.filter(Boolean).join("\n"));
}

export function g2Reviews(env: ToolEnv, need: string, g2Url: string): ToolCall {
  const tool = "factden/g2-reviews-scraper";
  return {
    tool,
    run: () =>
      actor(env, tool, { mode: "reviews", startUrls: [g2Url], maxReviewsPerProduct: 20, minRating: 1, maxRating: 3, fromDate: daysAgo(env.today, 365), sortReviews: "newest" }, 20, (it) =>
        evidence(need, tool, "review", env.today, {
          url: str(it, "reviewUrl") ?? g2Url,
          title: str(it, "reviewTitle"),
          text: reviewText([str(it, "reviewTitle"), str(it, "pros") && `Likes: ${str(it, "pros")}`, str(it, "cons") && `Dislikes: ${str(it, "cons")}`, str(it, "problemsSolved") && `Problems solved: ${str(it, "problemsSolved")}`, str(it, "whySwitched") && `Why switched: ${str(it, "whySwitched")}`]),
          observed_at: toDay(str(it, "submittedAt")),
          meta: { site: "G2", rating: str(it, "overallRating"), role: str(it, "reviewerRole"), company_size: str(it, "companySize"), incentivized: str(it, "isIncentivized"), switched_from: Array.isArray(get(it, "previousCompetitors")) ? (get(it, "previousCompetitors") as string[]).join(", ") : null },
        }),
      ),
  };
}

export function g2ReviewsFallback(env: ToolEnv, need: string, g2Url: string): ToolCall {
  const tool = "automation-lab/g2-scraper";
  return {
    tool,
    run: () =>
      actor(env, tool, { mode: "product_reviews", productUrls: [g2Url.replace(/\/reviews.*$/, "/reviews")], maxReviews: 20, sortReviews: "rating_low", publishedAfter: daysAgo(env.today, 365) }, 20, (it) =>
        evidence(need, tool, "review", env.today, {
          url: str(it, "url") ?? g2Url,
          title: str(it, "title"),
          text: reviewText([str(it, "title"), str(it, "reviewText"), str(it, "switchedReason") && `Why switched: ${str(it, "switchedReason")}`]),
          observed_at: toDay(str(it, "publishedAt", "submittedAt")),
          meta: { site: "G2", rating: str(it, "starRating"), incentivized: str(it, "sourceType") },
        }),
      ),
  };
}

export function g2ReviewsThird(env: ToolEnv, need: string, slug: string): ToolCall {
  const tool = "memo23/g2-scraper";
  return {
    tool,
    run: () =>
      actor(env, tool, { productSlugs: [slug], maxReviews: 20, maxItems: 20, starFilterCondition: "maximum", starFilterValue: 3, lookbackDays: 365 }, 20, (it) => {
        const qa = get(it, "review_question_answers");
        const answers = qa && typeof qa === "object" ? Object.entries(qa as Item).map(([q, a]) => `${q} ${String(a)}`) : [];
        return evidence(need, tool, "review", env.today, {
          url: str(it, "review_link") ?? "",
          title: str(it, "review_title"),
          text: reviewText([str(it, "review_title"), ...answers]),
          observed_at: toDay(str(it, "publish_date")),
          meta: { site: "G2", rating: str(it, "review_rating"), company_size: str(it, "reviewer.business_size"), incentivized: str(it, "incentivized") },
        });
      }),
  };
}

export function capterraReviews(env: ToolEnv, need: string, capterraUrl: string): ToolCall {
  const tool = "zen-studio/capterra-reviews-scraper";
  const productUrl = capterraUrl.replace(/\/?(reviews\/?)?$/, "/reviews/");
  return {
    tool,
    run: () =>
      actor(env, tool, { productUrl, maxResults: 30, sort: "MOST_RECENT", starRating: ["1", "2", "3"] }, 30, (it) =>
        evidence(need, tool, "review", env.today, {
          url: str(it, "reviewUrl") ?? productUrl,
          title: str(it, "title"),
          text: reviewText([str(it, "title"), str(it, "prosText") && `Pros: ${str(it, "prosText")}`, str(it, "consText") && `Cons: ${str(it, "consText")}`, str(it, "switchingReasons") && `Switching reasons: ${str(it, "switchingReasons")}`]),
          observed_at: toDay(str(it, "writtenOn")),
          meta: { site: "Capterra", rating: str(it, "overallRating"), role: str(it, "reviewer.jobTitle"), company_size: str(it, "reviewer.companySize"), incentivized: str(it, "incentivized") },
        }),
      ),
  };
}

export function softwareReviews(env: ToolEnv, need: string, productUrl: string, site: "Capterra" | "TrustRadius"): ToolCall {
  const tool = "lergassy/software-reviews-scraper";
  // Filtered runs page through every review and time out (2026-10-28 test): run unfiltered, filter in code.
  return {
    tool,
    run: () =>
      actor(env, tool, { productUrls: [productUrl], maxReviews: 30 }, 30, (it) =>
        evidence(need, tool, "review", env.today, {
          url: str(it, "reviewUrl") ?? productUrl,
          title: str(it, "title"),
          text: reviewText([str(it, "title"), str(it, "pros"), str(it, "cons"), str(it, "text", "reviewText")]),
          observed_at: toDay(str(it, "publishedAt")),
          meta: { site, rating: str(it, "rating"), rating_scale: str(it, "ratingScale") },
        }),
      ),
  };
}

export function trustRadiusReviews(env: ToolEnv, need: string, trUrl: string): ToolCall {
  const tool = "solidcode/trustradius-review-scraper";
  // Star and date filters returned nothing in the test; sortBy "critical" worked.
  return {
    tool,
    run: () =>
      actor(env, tool, { productUrls: [trUrl], maxReviewsPerProduct: 20, sortBy: "critical", includeReviewerInfo: false }, 20, (it) =>
        evidence(need, tool, "review", env.today, {
          url: str(it, "url") ?? trUrl,
          title: str(it, "heading"),
          text: reviewText([
            str(it, "heading"),
            Array.isArray(get(it, "pros")) ? `Pros: ${(get(it, "pros") as string[]).join("; ")}` : null,
            Array.isArray(get(it, "cons")) ? `Cons: ${(get(it, "cons") as string[]).join("; ")}` : null,
            str(it, "useCases") && `Use cases: ${str(it, "useCases")}`,
            str(it, "roi") && `ROI: ${str(it, "roi")}`,
            Array.isArray(get(it, "alternativesConsidered")) ? `Alternatives considered: ${(get(it, "alternativesConsidered") as string[]).join(", ")}` : null,
          ]),
          observed_at: toDay(str(it, "publishedDate")),
          meta: { site: "TrustRadius", rating: str(it, "rating"), rating_scale: "10" },
        }),
      ),
  };
}

// ---------- Communities ----------

function redditPost(need: string, tool: string, today: string, it: Item): EvidenceItem | null {
  if (str(it, "dataType") && str(it, "dataType") !== "post") return null;
  return evidence(need, tool, "thread", today, {
    url: str(it, "postUrl", "url") ?? "",
    title: str(it, "title"),
    text: scrubText([str(it, "title"), str(it, "body")].filter(Boolean).join("\n")),
    observed_at: toDay(str(it, "createdAt")),
    meta: { community: str(it, "communityName"), upvotes: str(it, "upVotes"), comments: str(it, "commentsCount", "numberOfComments") },
  });
}

export function reddit(env: ToolEnv, need: string, terms: string[]): ToolCall {
  const tool = "harshmaur/reddit-scraper";
  return {
    tool,
    run: () =>
      actor(env, tool, { searchTerms: terms, searchPosts: true, searchComments: false, searchSort: "relevance", searchTime: "year", crawlCommentsPerPost: false, maxPostsCount: 10, maxCommentsCount: 0, includeNSFW: false }, 10 * terms.length, (it) =>
        redditPost(need, tool, env.today, it),
      ),
  };
}

export function redditLite(env: ToolEnv, need: string, terms: string[]): ToolCall {
  const tool = "trudax/reddit-scraper-lite";
  return {
    tool,
    run: () =>
      actor(env, tool, { searches: terms, searchPosts: true, searchComments: false, searchCommunities: false, searchUsers: false, sort: "relevance", time: "year", maxItems: 10 * terms.length, maxPostCount: 10, maxComments: 0, skipCommunity: true, skipUserPosts: true, includeNSFW: false }, 10 * terms.length, (it) =>
        redditPost(need, tool, env.today, it),
      ),
  };
}

export function hackerNews(env: ToolEnv, need: string, query: string): ToolCall {
  const tool = "code:hn-algolia";
  return {
    tool,
    run: async () => {
      const hits = await env.free.hackerNews(query, daysAgo(env.today, 365), env.ctx);
      const items = hits
        .map((h) => evidence(need, tool, "thread", env.today, { url: h.url, title: h.title, text: scrubText(h.text), observed_at: toDay(h.created_at), meta: { points: h.points } }))
        .filter((x): x is EvidenceItem => x !== null);
      return { items, returned: hits.length, costUsd: 0 };
    },
  };
}

// ---------- The company's own social posts ----------

export function linkedinCompanyPosts(env: ToolEnv, need: string, companyUrl: string): ToolCall {
  const tool = "harvestapi/linkedin-company-posts";
  return {
    tool,
    run: () =>
      actor(env, tool, { targetUrls: [companyUrl], maxPosts: 15, scrapeReactions: false, scrapeComments: false, includeReposts: false }, 15, (it) =>
        evidence(need, tool, "post", env.today, {
          url: str(it, "linkedinUrl") ?? "",
          text: str(it, "content") ?? "",
          observed_at: toDay(str(it, "postedAt", "postedAt.date")),
          meta: { likes: str(it, "engagement.likes") },
        }),
      ),
  };
}

export function linkedinCompanyPostsFallback(env: ToolEnv, need: string, slug: string): ToolCall {
  const tool = "apimaestro/linkedin-company-posts";
  return {
    tool,
    run: () =>
      actor(env, tool, { company_name: slug, limit: 15, page_number: 1, sort: "recent" }, 15, (it) =>
        evidence(need, tool, "post", env.today, {
          url: (str(it, "post_url") ?? "").split("?")[0]!,
          text: str(it, "text") ?? "",
          observed_at: toDay(str(it, "posted_at.date")),
          meta: { reshared: str(it, "is_reshared") },
        }),
      ),
  };
}

function tweet(need: string, tool: string, today: string, it: Item): EvidenceItem | null {
  if (String(get(it, "isRetweet")) === "true" || String(get(it, "isRetweet")) === "True") return null;
  return evidence(need, tool, "post", today, { url: str(it, "url") ?? "", text: scrubText(str(it, "text") ?? ""), observed_at: toDay(str(it, "createdAt")), meta: { views: str(it, "viewCount") } });
}

export function xPosts(env: ToolEnv, need: string, handle: string): ToolCall {
  const tool = "apidojo/tweet-scraper";
  return { tool, run: () => actor(env, tool, { twitterHandles: [handle], maxItems: 20, sort: "Latest" }, 20, (it) => tweet(need, tool, env.today, it)) };
}

export function xPostsFallback(env: ToolEnv, need: string, handle: string): ToolCall {
  const tool = "kaitoeasyapi/twitter-x-data-tweet-scraper-pay-per-result-cheapest";
  return { tool, run: () => actor(env, tool, { twitterContent: `from:${handle} -filter:replies`, maxItems: 20, queryType: "Latest" }, 20, (it) => tweet(need, tool, env.today, it)) };
}

export function youtube(env: ToolEnv, need: string, channelUrl: string): ToolCall {
  const tool = "streamers/youtube-scraper";
  return {
    tool,
    run: () =>
      actor(env, tool, { startUrls: [{ url: channelUrl }], maxResults: 8, maxResultsShorts: 0, maxResultStreams: 0, sortVideosBy: "NEWEST", transcriptionAndSubtitle: "NONE" }, 8, (it) =>
        evidence(need, tool, "video", env.today, { url: str(it, "url") ?? "", title: str(it, "title"), text: [str(it, "title"), str(it, "description")].filter(Boolean).join("\n"), observed_at: toDay(str(it, "date")) }),
      ),
  };
}

export function youtubeFallback(env: ToolEnv, need: string, channelUrl: string): ToolCall {
  const tool = "streamers/youtube-channel-scraper";
  // Titles only, and relative dates ("23h ago") that are not parsed.
  return {
    tool,
    run: () =>
      actor(env, tool, { startUrls: [{ url: channelUrl }], maxResults: 8, maxResultsShorts: 0, maxResultStreams: 0, sortVideosBy: "NEWEST" }, 8, (it) =>
        evidence(need, tool, "video", env.today, { url: str(it, "url") ?? "", title: str(it, "title"), text: str(it, "title") ?? "", observed_at: toDay(str(it, "date")) }),
      ),
  };
}

// ---------- People at the target company (kept, private to the user; D190) ----------

export interface Person {
  name: string;
  title: string | null;
  profile_url: string;
  started_on: string | null;
  location: string | null;
}

export async function companyPeople(env: ToolEnv, companyUrl: string, slug: string, titles: string[], max: number): Promise<{ people: Person[]; tool: string; costUsd: number; error: string | null }> {
  const map = (it: Item): Person | null => {
    const name = str(it, "name", "fullname");
    const url = str(it, "linkedinUrl", "profile_url");
    return name && url ? { name, title: str(it, "title", "headline"), profile_url: url, started_on: str(it, "startedOn"), location: str(it, "location") } : null;
  };
  try {
    const r = await env.apify.run("harvestapi/linkedin-company-employees", { profileScraperMode: "Short ($4 per 1k)", maxItems: max, companies: [companyUrl], jobTitles: titles, takePages: 1 }, { maxItems: max }, env.ctx);
    const people = r.items.map(map).filter((p): p is Person => p !== null);
    if (people.length) return { people, tool: "harvestapi/linkedin-company-employees", costUsd: r.costUsd, error: null };
  } catch {
    /* fall through to the fallback actor */
  }
  try {
    const r = await env.apify.run("apimaestro/linkedin-company-employees-scraper-no-cookies", { identifier: slug, max_employees: max, job_title: "marketing" }, { maxItems: max }, env.ctx);
    return { people: r.items.map(map).filter((p): p is Person => p !== null), tool: "apimaestro/linkedin-company-employees-scraper-no-cookies", costUsd: r.costUsd, error: null };
  } catch (e) {
    return { people: [], tool: "both people actors", costUsd: 0, error: e instanceof Error ? e.message : String(e) };
  }
}

export function personPosts(env: ToolEnv, need: string, people: Person[]): ToolCall {
  const tool = "harvestapi/linkedin-profile-posts";
  const ours = (it: Item) => {
    const author = get(it, "author");
    const name = typeof author === "string" ? author : author && typeof author === "object" ? str(author as Item, "name") : null;
    return name ? people.find((p) => p.name === name) ?? null : null;
  };
  return {
    tool,
    run: () =>
      actor(
        env,
        tool,
        { targetUrls: people.map((p) => p.profile_url), maxPosts: 5, postedLimit: "6months", scrapeReactions: false, scrapeComments: false },
        5 * people.length,
        (it) => {
          const p = ours(it);
          if (!p) return null; // company reposts and other people's posts surfaced in the feed
          return evidence(need, tool, "post", env.today, {
            url: str(it, "linkedinUrl") ?? "",
            title: `${p.name}, ${p.title ?? "unknown title"}`,
            text: str(it, "content") ?? "",
            observed_at: toDay(str(it, "postedAt", "postedAt.date")),
            meta: { person: p.name, person_title: p.title },
          });
        },
        false,
      ),
  };
}

export function personPostsFallback(env: ToolEnv, need: string, people: Person[]): ToolCall {
  const tool = "apimaestro/linkedin-profile-posts";
  const username = (u: string) => /linkedin\.com\/in\/([^/?#]+)/.exec(u)?.[1] ?? null;
  return {
    tool,
    run: async () => {
      const out: ToolOutcome = { items: [], returned: 0, costUsd: 0 };
      for (const p of people) {
        const u = username(p.profile_url);
        if (!u) continue;
        const r = await actor(
          env,
          tool,
          { username: u, total_posts: 5, limit: 5 },
          5,
          (it) => {
            const day = toDay(str(it, "posted_at", "posted_at.date"));
            if (!day || day < daysAgo(env.today, 183)) return null; // no date filter in this actor
            return evidence(need, tool, "post", env.today, { url: (str(it, "url") ?? "").replace(/[?&]rcm=[^&]*/, ""), title: `${p.name}, ${p.title ?? "unknown title"}`, text: str(it, "text") ?? "", observed_at: day, meta: { person: p.name, person_title: p.title } });
          },
          false,
        );
        out.items.push(...r.items);
        out.returned += r.returned;
        out.costUsd += r.costUsd;
      }
      return out;
    },
  };
}

// ---------- Identifiers (code, D192) ----------

/** Homepage text and its outgoing links, for finding the company's social pages and site sections. */
export async function homepage(env: ToolEnv, domain: string): Promise<{ text: string; links: string[]; costUsd: number } | null> {
  const url = `https://${domain}/`;
  try {
    const r = await env.apify.run("apify/web-fetch", { url, formats: ["markdown", "links"] }, { maxItems: 1 }, env.ctx);
    const it = r.items[0];
    if (it) {
      const links = (get(it, "links") as unknown[] | undefined)?.filter((l): l is string => typeof l === "string") ?? [];
      return { text: cleanMarkdown(str(it, "markdown") ?? ""), links, costUsd: r.costUsd };
    }
  } catch {
    /* plain GET below */
  }
  const g = await env.free.plainGet(url, env.ctx).catch(() => null);
  return g ? { text: g.text, links: [], costUsd: 0 } : null;
}

export interface SocialLinks {
  linkedin_url: string | null;
  x_handle: string | null;
  youtube_url: string | null;
  facebook_url: string | null;
}

export function socialLinks(links: string[]): SocialLinks {
  const find = (re: RegExp) => links.map((l) => re.exec(l)).find(Boolean) ?? null;
  const li = find(/^https?:\/\/([a-z]{2,3}\.)?linkedin\.com\/company\/([^/?#]+)/i);
  const x = find(/^https?:\/\/(www\.)?(x|twitter)\.com\/(?!intent|share|home)([A-Za-z0-9_]{1,15})\/?(\?|$)/i);
  const yt = find(/^https?:\/\/(www\.)?youtube\.com\/(channel\/[^/?#]+|@[^/?#]+|c\/[^/?#]+|user\/[^/?#]+)/i);
  const fb = find(/^https?:\/\/(www\.)?facebook\.com\/(?!sharer|share|dialog|plugins)([^/?#]+)\/?(\?|$)/i);
  return {
    linkedin_url: li ? `https://www.linkedin.com/company/${li[2]}/` : null,
    x_handle: x ? x[3]! : null,
    youtube_url: yt ? `https://www.youtube.com/${yt[2]}` : null,
    facebook_url: fb ? `https://www.facebook.com/${fb[2]}/` : null,
  };
}

/**
 * Social accounts the homepage does not link (Gong's YouTube, Common Room's X; 2026-10-29 runs), from
 * "site:youtube.com" and "site:x.com" search results. A handle must contain the company name, or the result title
 * must, so staff profiles and namesakes are skipped.
 */
export function socialFromSearch(results: { url: string; title?: string | null }[], companyName: string): Pick<SocialLinks, "x_handle" | "youtube_url"> {
  const word = companyName.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const norm = (v: string | null | undefined) => (v ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  const pick = (re: RegExp, handle: (m: RegExpExecArray) => string) =>
    results.map((r) => ({ r, m: re.exec(r.url) })).find(({ r, m }) => m && (norm(handle(m)).includes(word) || norm(r.title).startsWith(word)))?.m ?? null;
  const x = pick(/^https?:\/\/(www\.)?(x|twitter)\.com\/(?!intent|share|home|search|i\/)([A-Za-z0-9_]{1,15})\/?(\?|$)/i, (m) => m[3]!);
  const yt = pick(/^https?:\/\/(www\.)?youtube\.com\/(channel\/[^/?#]+|@[^/?#]+|c\/[^/?#]+|user\/[^/?#]+)\/?([a-z]+\/?)?(\?|$)/i, (m) => m[2]!);
  return { x_handle: x ? x[3]! : null, youtube_url: yt ? `https://www.youtube.com/${yt[2]}` : null };
}

/** Review-site product pages from search results ("site:g2.com/products <name>" and similar). */
export function reviewSiteUrls(results: { url: string }[], companyName: string): { g2_url: string | null; capterra_url: string | null; trustradius_url: string | null } {
  const word = companyName.toLowerCase().replace(/[^a-z0-9]+/g, "");
  const match = (re: RegExp) =>
    results
      .map((r) => re.exec(r.url))
      .find((m) => m && m[2]!.toLowerCase().replace(/[^a-z0-9]+/g, "").includes(word)) ?? null;
  const g2 = match(/^(https?:\/\/(?:www\.)?g2\.com\/products\/([^/?#]+))/i);
  const cap = match(/^(https?:\/\/(?:www\.)?capterra\.com\/p\/\d+\/([^/?#]+))/i);
  const tr = match(/^(https?:\/\/(?:www\.)?trustradius\.com\/products\/([^/?#]+))/i);
  return {
    g2_url: g2 ? `${g2[1]}/reviews` : null,
    capterra_url: cap ? `${cap[1]}/` : null,
    trustradius_url: tr ? `${tr[1]}/reviews` : null,
  };
}

/** Same-site links whose path matches a pattern, de-duplicated, without anchors and queries. */
export function siteLinks(links: string[], domain: string, pattern: RegExp, limit: number): string[] {
  const host = domain.replace(/^www\./, "");
  const out = new Set<string>();
  for (const l of links) {
    const m = /^https?:\/\/(www\.)?([^/?#]+)(\/[^?#]*)?/i.exec(l);
    if (!m || m[2]!.toLowerCase() !== host || !pattern.test(m[3] ?? "/")) continue;
    out.add(`https://${m[1] ?? ""}${m[2]}${(m[3] ?? "/").replace(/\/+$/, "") || "/"}`);
    if (out.size >= limit) break;
  }
  return [...out];
}

// ---------- LinkedIn company page (id, headcount, specialties) ----------

export interface LinkedInCompany {
  id: string | null;
  employee_count: number | null;
  item: EvidenceItem | null;
  costUsd: number;
}

/** harvestapi/linkedin-company (tested 2026-10-28): numeric id (needed by the LinkedIn ads fallback), headcount, specialties. */
export async function linkedinCompany(env: ToolEnv, companyUrl: string): Promise<LinkedInCompany> {
  const tool = "harvestapi/linkedin-company";
  try {
    const r = await env.apify.run(tool, { companies: [companyUrl] }, { maxItems: 1 }, env.ctx);
    const it = r.items[0];
    if (!it) return { id: null, employee_count: null, item: null, costUsd: r.costUsd };
    const count = typeof get(it, "employeeCount") === "number" ? (get(it, "employeeCount") as number) : null;
    const specs = Array.isArray(get(it, "specialities")) ? (get(it, "specialities") as string[]).join(", ") : null;
    const text = [
      str(it, "tagline") && `Tagline: ${str(it, "tagline")}`,
      count !== null && `Employees on LinkedIn: ${count} (range ${str(it, "employeeCountRange.start") ?? "?"} to ${str(it, "employeeCountRange.end") ?? "?"})`,
      specs && `Specialties: ${specs}`,
      str(it, "description") && `About: ${str(it, "description")}`,
    ]
      .filter(Boolean)
      .join("\n");
    return {
      id: str(it, "id"),
      employee_count: count,
      item: evidence("linkedin_company_page", tool, "profile", env.today, { url: companyUrl, title: `${str(it, "name") ?? "Company"} on LinkedIn`, text }),
      costUsd: r.costUsd,
    };
  } catch {
    return { id: null, employee_count: null, item: null, costUsd: 0 };
  }
}

/** Third LinkedIn ads layer: advertiser-name search. It matches names that contain the term, so code keeps exact names only (2026-10-28 test). */
export function linkedinAdsByName(env: ToolEnv, need: string, companyName: string): ToolCall {
  const tool = "scrapesage/linkedin-ad-library-scraper";
  const want = companyName.trim().toLowerCase();
  return {
    tool,
    run: () =>
      actor(env, tool, { advertiserNames: [companyName], maxAds: 30, enrichAdDetails: false }, 30, (it) =>
        (str(it, "advertiserName") ?? "").trim().toLowerCase() !== want
          ? null
          : evidence(need, tool, "ad", env.today, {
              url: str(it, "adUrl") ?? "",
              title: str(it, "headline"),
              text: [str(it, "headline"), str(it, "bodyText")].filter(Boolean).join("\n"),
              observed_at: toDay(str(it, "firstShownDate")),
              meta: { cta: str(it, "ctaText"), landing_url: str(it, "destinationUrl") },
            }),
      ),
  };
}

// ---------- People: profiles, recruiters, comments ----------

function experienceLine(e: unknown): string | null {
  if (Array.isArray(e)) return e.filter((x) => typeof x === "string").join(", ") || null;
  if (e && typeof e === "object") {
    const o = e as Item;
    const parts = [str(o, "position", "title"), str(o, "companyName", "company"), str(o, "startDate", "start", "startDate.text"), str(o, "endDate", "end", "endDate.text")];
    return parts.some(Boolean) ? `${parts[0] ?? "?"} at ${parts[1] ?? "?"} (${parts[2] ?? "?"} to ${parts[3] ?? "present"})` : null;
  }
  return null;
}

function profileItem(need: string, tool: string, today: string, p: Person, it: Item): EvidenceItem | null {
  const exp = (get(it, "experience") as unknown[] | undefined) ?? [];
  const text = [
    str(it, "headline") && `Headline: ${str(it, "headline")}`,
    str(it, "about") && `About: ${str(it, "about")}`,
    exp.length ? `Recent roles: ${exp.slice(0, 3).map(experienceLine).filter(Boolean).join("; ")}` : null,
  ]
    .filter(Boolean)
    .join("\n");
  return evidence(need, tool, "profile", today, { url: p.profile_url, title: `${p.name}, ${p.title ?? "unknown title"}`, text, meta: { person: p.name, person_title: p.title } });
}

/** Leaders' profiles: headline, about and recent roles (how long in the seat, where they came from). */
export function personProfiles(env: ToolEnv, need: string, people: Person[]): ToolCall {
  const tool = "harvestapi/linkedin-profile-scraper";
  const norm = (u: string) => u.replace(/^https?:\/\/(www\.)?/, "").replace(/[?#].*$/, "").replace(/\/+$/, "").toLowerCase();
  const byUrl = (u: string | null) => people.find((p) => u && norm(p.profile_url) === norm(u)) ?? null;
  return {
    tool,
    run: () =>
      actor(
        env,
        tool,
        { profileScraperMode: "Profile details no email ($4 per 1k)", queries: people.map((p) => p.profile_url) },
        people.length,
        (it) => {
          // The employee search returns internal-id URLs (/in/ACwAA...) and this actor returns vanity URLs, so match
          // on the URL that was asked for, then the returned URL, then the full name (2026-10-28 run).
          const full = [str(it, "firstName"), str(it, "lastName")].filter(Boolean).join(" ") || str(it, "name", "fullName");
          const p = byUrl(str(it, "originalQuery.query", "originalQuery.url", "originalQuery")) ?? byUrl(str(it, "linkedinUrl", "url")) ?? people.find((x) => full && x.name.toLowerCase() === full.toLowerCase()) ?? null;
          return p ? profileItem(need, tool, env.today, p, it) : null;
        },
        false,
      ),
  };
}

export function personProfilesFallback(env: ToolEnv, need: string, people: Person[]): ToolCall {
  const tool = "apimaestro/linkedin-profile-detail";
  return {
    tool,
    run: async () => {
      const out: ToolOutcome = { items: [], returned: 0, costUsd: 0 };
      for (const p of people) {
        const u = /linkedin\.com\/in\/([^/?#]+)/.exec(p.profile_url)?.[1];
        if (!u) continue;
        const r = await actor(env, tool, { username: u, includeEmail: false }, 1, (it) => profileItem(need, tool, env.today, p, it), false);
        out.items.push(...r.items);
        out.returned += r.returned;
        out.costUsd += r.costUsd;
      }
      return out;
    },
  };
}

/** What leaders comment on: their own words plus the colleague post they answered (team changes, launches, events). */
export function personComments(env: ToolEnv, need: string, people: Person[]): ToolCall {
  const tool = "harvestapi/linkedin-profile-comments";
  return {
    tool,
    run: async () => {
      const out: ToolOutcome = { items: [], returned: 0, costUsd: 0 };
      for (const p of people) {
        const r = await actor(
          env,
          tool,
          { profiles: [p.profile_url], maxItems: 5, postedLimit: "6months" },
          5,
          (it) => {
            const post = str(it, "post.content");
            const comment = str(it, "commentary");
            if (!post || !comment) return null;
            return evidence(need, tool, "post", env.today, {
              url: str(it, "post.linkedinUrl", "linkedinUrl") ?? "",
              title: `${p.name} commented on a post by ${str(it, "post.author.name") ?? "someone"}`,
              text: `Comment by ${p.name}: ${comment}\nOn this post: ${post.slice(0, 1500)}`,
              observed_at: toDay(str(it, "createdAt")),
              meta: { person: p.name, person_title: p.title },
            });
          },
          false,
        );
        out.items.push(...r.items);
        out.returned += r.returned;
        out.costUsd += r.costUsd;
      }
      return out;
    },
  };
}

/** Recruiters and HR at the company (LinkedIn function 12, Human Resources): found for outreach, not used as evidence. */
export async function companyRecruiters(env: ToolEnv, companyUrl: string, max = 5): Promise<{ people: Person[]; costUsd: number; error: string | null }> {
  try {
    const r = await env.apify.run(
      "harvestapi/linkedin-profile-search",
      { profileScraperMode: "Short", currentCompanies: [companyUrl], functionIds: ["12"], currentJobTitles: ["Recruiter", "Talent Acquisition", "Technical Recruiter", "Head of Talent"], maxItems: max, takePages: 1 },
      { maxItems: max },
      env.ctx,
    );
    const people = r.items
      .map((it): Person | null => {
        const pos = ((get(it, "currentPositions") as Item[] | undefined) ?? [])[0];
        const name = [str(it, "firstName"), str(it, "lastName")].filter(Boolean).join(" ");
        const url = str(it, "linkedinUrl");
        return name && url ? { name, title: pos ? str(pos, "title") : null, profile_url: url, started_on: null, location: str(it, "location.linkedinText") } : null;
      })
      .filter((p): p is Person => p !== null);
    return { people, costUsd: r.costUsd, error: null };
  } catch (e) {
    return { people: [], costUsd: 0, error: e instanceof Error ? e.message : String(e) };
  }
}
