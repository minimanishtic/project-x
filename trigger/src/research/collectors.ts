// Research collectors (code, D187, D191 to D194). Each collector runs its data needs through layered tools and returns
// filtered evidence plus a record of what was searched. No LLM here except the URL finder passed in for discovery
// searches (Claude web search finds URLs only; the tools fetch them, D192).
import type { CallContext } from "@app/integrations/base";
import type { AtsFeeds, ApifyJobs, CareersPage, JobPosting } from "@app/integrations/jobs";
import { detectAts } from "@app/integrations/jobs";
import {
  capterraReviews, companyPeople, crawl, g2Reviews, g2ReviewsFallback, g2ReviewsThird, googleAds, googleAdsFallback, googleSearch,
  hackerNews, homepage, linkedinAds, linkedinAdsById, linkedinAdsByName, linkedinCompany, linkedinCompanyPosts, linkedinCompanyPostsFallback, metaAds, metaAdsByPage, personPosts,
  personPostsFallback, personComments, personProfiles, personProfilesFallback, companyRecruiters, plainGet, reddit, redditLite, reviewSiteUrls, runNeed, socialFromSearch, siteLinks, socialLinks, softwareReviews, trustRadiusReviews,
  wayback, webFetch, xPosts, xPostsFallback, youtube, youtubeFallback,
  type NeedSpec, type Person, type ToolCall, type ToolEnv,
} from "@app/integrations/research";
import type { CollectorId, CompanyTarget, EvidenceItem, NeedResult } from "@app/schemas";

export interface ResearchDeps {
  env: ToolEnv;
  jobs: { ats: AtsFeeds; careers: CareersPage; apify: ApifyJobs };
  /** Claude web search for URLs only (A17). Optional: without it, discovery uses the Google search actor alone. */
  findUrls?: (queries: string[]) => Promise<{ query: string; url: string; title: string | null }[]>;
}

export interface CollectorOutput {
  collector: CollectorId;
  needs: NeedResult[];
}

const day = (today: string, minus: number) => new Date(Date.parse(today) - minus * 86_400_000).toISOString().slice(0, 10);

/** Usable-item filters (D194): right company, enough text, inside the date window when the item has a date. */
export function mentions(it: EvidenceItem, t: { name: string; domain: string }): boolean {
  const hay = `${it.title ?? ""} ${it.text} ${it.url}`.toLowerCase();
  return hay.includes(t.name.toLowerCase()) || hay.includes(t.domain.toLowerCase().replace(/^www\./, ""));
}
export const within = (it: EvidenceItem, today: string, days: number) => !it.observed_at || it.observed_at >= day(today, days);
const textAtLeast = (n: number) => (it: EvidenceItem) => it.text.replace(/\s+/g, " ").trim().length >= n;

// ---------- Identifiers ----------

export interface Discovery {
  target: CompanyTarget;
  links: string[];
  /** The LinkedIn company page as evidence (tagline, headcount, specialties), when found. */
  linkedinPage: EvidenceItem | null;
  costUsd: number;
}

export async function discoverTarget(d: ResearchDeps, name: string, domain: string): Promise<Discovery> {
  const home = await homepage(d.env, domain);
  const links = home?.links ?? [];
  const social = socialLinks(links);
  // Accounts the homepage does not link are searched for in the same search run.
  const extra = [...(social.youtube_url ? [] : [`site:youtube.com ${name} ${domain}`]), ...(social.x_handle ? [] : [`site:x.com ${name} ${domain}`])];
  const search = await googleSearch(d.env, "identifiers", [`site:g2.com/products ${name}`, `site:capterra.com/p ${name}`, `site:trustradius.com/products ${name}`, ...extra]).run().catch(() => ({ items: [], returned: 0, costUsd: 0 }));
  const sites = reviewSiteUrls(search.items, name);
  const found = socialFromSearch(search.items, name);
  const careers = siteLinks(links, domain, /\/(careers|jobs|join)/i, 1)[0] ?? null;
  const li = social.linkedin_url ? await linkedinCompany(d.env, social.linkedin_url) : { id: null, employee_count: null, item: null, costUsd: 0 };
  return {
    target: { name, domain, ...social, x_handle: social.x_handle ?? found.x_handle, youtube_url: social.youtube_url ?? found.youtube_url, ...sites, careers_url: careers, linkedin_id: li.id, employee_count: li.employee_count },
    links,
    linkedinPage: li.item,
    costUsd: (home?.costUsd ?? 0) + search.costUsd + li.costUsd,
  };
}

// ---------- A: what the company says ----------

export async function collectCompanySays(d: ResearchDeps, t: CompanyTarget, links: string[], linkedinPage: EvidenceItem | null = null): Promise<CollectorOutput> {
  const { env } = d;
  const c = "company_says" as const;
  const home = `https://${t.domain}/`;
  const pages = siteLinks(links, t.domain, /\/(pricing|plans|product|products|platform|solutions?|features?|use-cases?|why-|compare|vs)/i, 8);
  const assets = siteLinks(links, t.domain, /\/(customers?|case-stud|stories|resources|whitepapers?|ebooks?|reports?|guides?|blog|newsroom|press)/i, 3);
  // Article-level pages (a slug after the section) from the homepage links; index pages alone say little (Databricks run).
  const deep = siteLinks(links, t.domain, /\/(customers?|case-stud\w*|stories|resources|whitepapers?|ebooks?|reports?|guides?|blog|newsroom|press)\/[^/]+/i, 10);
  const pricing = pages.find((p) => /pricing|plans/i.test(p));
  const specs: NeedSpec[] = [
    { need: "homepage", collector: c, minimum: 1, usable: textAtLeast(300), layers: [() => [webFetch(env, "homepage", home)], () => [crawl(env, "homepage", home, 1)], () => [plainGet(env, "homepage", home)]] },
    {
      need: "product_pricing_docs",
      collector: c,
      minimum: Math.min(3, Math.max(1, pages.length)),
      usable: textAtLeast(300),
      layers: [() => pages.map((u) => webFetch(env, "product_pricing_docs", u)), () => [crawl(env, "product_pricing_docs", home, 8)], () => pages.map((u) => plainGet(env, "product_pricing_docs", u))],
    },
    {
      need: "assets_and_case_studies",
      collector: c,
      minimum: 5,
      usable: textAtLeast(300),
      keep: 15,
      layers: [
        () => [...deep.slice(0, 8).map((u) => webFetch(env, "assets_and_case_studies", u)), ...assets.map((u) => crawl(env, "assets_and_case_studies", u, 5))],
        () => [
          {
            tool: "code:sitemap",
            run: async () => {
              const urls = (await env.free.sitemapUrls(t.domain, /\/(customers|case-stud\w*|stories|blog|resources)\/[^/]+/i, env.ctx, 8)).filter((u) => !deep.includes(u));
              const got = await Promise.all(urls.map((u) => webFetch(env, "assets_and_case_studies", u).run().catch(() => ({ items: [], returned: 0, costUsd: 0 }))));
              return { items: got.flatMap((g) => g.items), returned: got.reduce((n, g) => n + g.returned, 0), costUsd: got.reduce((n, g) => n + g.costUsd, 0) };
            },
          },
        ],
      ],
    },
    {
      need: "wayback",
      collector: c,
      minimum: 1,
      usable: textAtLeast(200),
      layers: [() => [wayback(env, "wayback", home, 12), wayback(env, "wayback", home, 6), ...(pricing ? [wayback(env, "wayback", pricing, 12)] : [])]],
    },
    {
      need: "linkedin_ads",
      collector: c,
      minimum: 5,
      usable: textAtLeast(20),
      layers: [
        () => (t.linkedin_url ? [linkedinAds(env, "linkedin_ads", t.linkedin_url)] : []),
        () => (t.linkedin_id ? [linkedinAdsById(env, "linkedin_ads", t.linkedin_id)] : []),
        () => [linkedinAdsByName(env, "linkedin_ads", t.name)],
      ],
    },
    { need: "google_ads", collector: c, minimum: 5, layers: [() => [googleAds(env, "google_ads", t.domain)], () => [googleAdsFallback(env, "google_ads", t.domain)]] },
    {
      need: "meta_ads",
      collector: c,
      minimum: 5,
      usable: textAtLeast(20),
      layers: [() => [metaAds(env, "meta_ads", t.domain)], () => (t.facebook_url ? [metaAdsByPage(env, "meta_ads", t.facebook_url)] : [])],
    },
    {
      need: "linkedin_company_posts",
      collector: c,
      minimum: 5,
      usable: (it) => within(it, env.today, 183) && textAtLeast(40)(it),
      layers: [
        () => (t.linkedin_url ? [linkedinCompanyPosts(env, "linkedin_company_posts", t.linkedin_url)] : []),
        () => {
          const slug = t.linkedin_url ? /company\/([^/]+)/.exec(t.linkedin_url)?.[1] : null;
          return slug ? [linkedinCompanyPostsFallback(env, "linkedin_company_posts", slug)] : [];
        },
      ],
    },
    {
      need: "x_posts",
      collector: c,
      minimum: 10,
      usable: (it) => within(it, env.today, 183) && textAtLeast(30)(it),
      layers: [() => (t.x_handle ? [xPosts(env, "x_posts", t.x_handle)] : []), () => (t.x_handle ? [xPostsFallback(env, "x_posts", t.x_handle)] : [])],
    },
    {
      need: "youtube",
      collector: c,
      minimum: 3,
      usable: (it) => within(it, env.today, 365),
      layers: [() => (t.youtube_url ? [youtube(env, "youtube", t.youtube_url)] : []), () => (t.youtube_url ? [youtubeFallback(env, "youtube", t.youtube_url)] : [])],
    },
  ];
  const page: NeedResult = linkedinPage
    ? { need: "linkedin_company_page", collector: c, minimum: 1, items: [linkedinPage], attempts: [{ tool: "harvestapi/linkedin-company", layer: 1, status: "ok", usable: 1, returned: 1, cost_usd: 0, error: null }], absence: null }
    : { need: "linkedin_company_page", collector: c, minimum: 1, items: [], attempts: [], absence: `searched ${t.linkedin_url ? "harvestapi/linkedin-company" : "no tool (LinkedIn company page not found on the homepage)"}: nothing found` };
  return { collector: c, needs: [page, ...(await Promise.all(specs.map(runNeed)))] };
}

// ---------- B: where it invests and who it sells to ----------

function jobItem(j: JobPosting, today: string): EvidenceItem {
  return {
    need: "jobs",
    tool: j.source,
    kind: "job",
    url: j.url,
    observed_at: j.posted_at ? (/^\d{4}-\d{2}-\d{2}/.exec(j.posted_at)?.[0] ?? null) : null,
    fetched_at: today,
    title: j.title,
    text: `${j.title}${j.location ? ` (${j.location})` : ""}\n${j.description.slice(0, 1500)}`,
    meta: { source: j.source },
  };
}

const JOB_FAMILIES: [string, RegExp][] = [
  ["product marketing", /product marketing|\bpmm\b/i],
  ["other marketing", /marketing|demand gen|growth|brand|content|communications|\bpr\b|events/i],
  ["sales", /sales|account executive|\bae\b|business development|\bbdr\b|\bsdr\b|partner/i],
  ["customer success and support", /customer success|support|solutions architect|solutions engineer|professional services|consult/i],
  ["product management", /product manager|product management|\bpm\b/i],
  ["engineering and data", /engineer|developer|scientist|research|\bml\b|data|security|infrastructure|sre/i],
];

/** Open roles counted by function (code). One summary item says more about where hiring goes than a sample of postings. */
export function jobsSummary(items: EvidenceItem[], boardUrl: string, today: string): EvidenceItem | null {
  if (items.length < 10) return null;
  const counts = new Map<string, number>();
  for (const it of items) {
    const fam = JOB_FAMILIES.find(([, re]) => re.test(it.title ?? ""))?.[0] ?? "other";
    counts.set(fam, (counts.get(fam) ?? 0) + 1);
  }
  const lines = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}: ${n} (${Math.round((100 * n) / items.length)}%)`);
  return { need: "jobs", tool: "code:jobs-summary", kind: "job", url: boardUrl, observed_at: today, fetched_at: today, title: `Open roles by function (${items.length} postings)`, text: `Open roles counted by job title on ${today}: ${items.length} in total.\n${lines.join("\n")}`, meta: { total: items.length } };
}

const gtmFirst = (a: EvidenceItem, b: EvidenceItem) => Number(!/marketing|growth|demand|sales|product/i.test(a.title ?? "")) - Number(!/marketing|growth|demand|sales|product/i.test(b.title ?? ""));

function jobsTools(d: ResearchDeps, t: CompanyTarget): ToolCall[] {
  const ctx = d.env.ctx;
  const ats: ToolCall = {
    tool: "code:ats-feeds",
    run: async () => {
      let det: { provider: "greenhouse" | "lever" | "ashby"; slug: string } | null = null;
      if (t.careers_url) {
        const page = await d.jobs.careers.read(t.careers_url, t.name, ctx).catch(() => null);
        det = page ? detectAts(t.careers_url, page.html) : null;
      }
      // Careers pages often load the job board with scripts, so detection misses it (Databricks, 2026-10-28 run).
      // Then try the public boards with slugs guessed from the name and domain; a wrong guess returns nothing.
      const guesses = [...new Set([t.domain.split(".")[0]!, t.name.toLowerCase().replace(/[^a-z0-9]+/g, ""), t.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")])];
      const tries = det ? [det] : (["greenhouse", "ashby", "lever"] as const).flatMap((provider) => guesses.map((slug) => ({ provider, slug })));
      for (const tr of tries) {
        const jobs = await d.jobs.ats.jobs(tr.provider, tr.slug, t.name, ctx).catch(() => []);
        if (jobs.length) {
          const all = jobs.map((j) => jobItem(j, d.env.today));
          const board = tr.provider === "greenhouse" ? `https://boards.greenhouse.io/${tr.slug}` : tr.provider === "lever" ? `https://jobs.lever.co/${tr.slug}` : `https://jobs.ashbyhq.com/${tr.slug}`;
          const summary = jobsSummary(all, board, d.env.today);
          return { items: [...(summary ? [summary] : []), ...all.sort(gtmFirst)], returned: jobs.length, costUsd: 0 };
        }
      }
      return { items: [], returned: 0, costUsd: 0 };
    },
  };
  const board = (source: "apify_indeed" | "apify_google_jobs"): ToolCall => ({
    tool: source,
    run: async () => {
      const jobs = await d.jobs.apify.search(source, { query: `"${t.name}"`, country: "US", maxItems: 20, company: t.name }, ctx);
      const mine = jobs.filter((j) => j.company.toLowerCase().includes(t.name.toLowerCase()));
      return { items: mine.map((j) => jobItem(j, d.env.today)), returned: jobs.length, costUsd: 0 };
    },
  });
  return [ats, board("apify_indeed"), board("apify_google_jobs")];
}

const DISCOVERY_QUERIES = (n: string) => [
  `"${n}" funding OR raises OR valuation OR acquires OR acquisition`,
  `"${n}" launches OR announces OR "new product"`,
  `"${n}" "chief marketing officer" OR CMO OR "head of product marketing" OR layoffs OR reorganization`,
  `"${n}" vs`,
  `"${n}" alternatives`,
  `"${n}" employees OR headcount`,
];

/** Up to n URLs taken in turn from each search query (and each tool), skipping repeats and near-identical titles. */
export function roundRobin(items: EvidenceItem[], n: number): string[] {
  const groups = new Map<string, EvidenceItem[]>();
  for (const it of items) {
    const k = `${it.tool}|${String(it.meta.query ?? "")}`;
    groups.set(k, [...(groups.get(k) ?? []), it]);
  }
  const out: string[] = [];
  const titles = new Set<string>();
  const lists = [...groups.values()];
  for (let i = 0; out.length < n && lists.some((l) => l.length > i); i++) {
    for (const l of lists) {
      const it = l[i];
      if (!it || out.length >= n || out.includes(it.url)) continue;
      const tk = (it.title ?? "").toLowerCase().replace(/[^a-z0-9 ]/g, "").split(" ").slice(0, 6).join(" ");
      if (tk && titles.has(tk)) continue;
      titles.add(tk);
      out.push(it.url);
    }
  }
  return out;
}

export async function collectInvestsAndSells(d: ResearchDeps, t: CompanyTarget): Promise<CollectorOutput> {
  const { env } = d;
  const c = "invests_and_sells" as const;
  const own = (u: string) => u.toLowerCase().includes(t.domain.toLowerCase());
  const reviewHosts = /g2\.com|capterra\.com|trustradius\.com|reddit\.com|linkedin\.com|x\.com|twitter\.com|facebook\.com|youtube\.com/i;

  const claudeSearch: ToolCall | null = d.findUrls
    ? {
        tool: "claude:web-search",
        run: async () => {
          const res = await d.findUrls!(DISCOVERY_QUERIES(t.name));
          const items = res
            .filter((r) => /^https?:\/\//.test(r.url))
            .map((r): EvidenceItem => ({ need: "press_and_discovery", tool: "claude:web-search", kind: "search_result", url: r.url, observed_at: null, fetched_at: env.today, title: r.title, text: r.title ?? r.url, meta: { query: r.query } }));
          return { items, returned: res.length, costUsd: 0 };
        },
      }
    : null;

  const [jobs, filings, search] = await Promise.all([
    runNeed({ need: "jobs", collector: c, minimum: 10, usable: (it) => within(it, env.today, 120), keep: 60, layers: [() => jobsTools(d, t), () => (t.careers_url ? [webFetch(env, "jobs", t.careers_url)] : [])] }),
    runNeed({
      need: "filings",
      collector: c,
      minimum: 1,
      layers: [
        () => [
          {
            tool: "code:sec-edgar",
            run: async () => {
              const f = await env.free.secFilings(t.name, env.ctx, day(env.today, 365));
              const items = f.map((x): EvidenceItem => ({ need: "filings", tool: "code:sec-edgar", kind: "filing", url: x.url, observed_at: x.filed, fetched_at: env.today, title: `${x.form} filed ${x.filed}`, text: `${x.form} filed ${x.filed}${x.description ? `: ${x.description}` : ""}`, meta: { form: x.form } }));
              return { items, returned: f.length, costUsd: 0 };
            },
          },
        ],
      ],
    }),
    runNeed({
      need: "press_and_discovery",
      collector: c,
      minimum: 5,
      usable: (it) => mentions(it, t) && !reviewHosts.test(it.url),
      keep: 40,
      layers: [() => [googleSearch(env, "press_and_discovery", DISCOVERY_QUERIES(t.name), { afterDays: 365 }), ...(claudeSearch ? [claudeSearch] : [])]],
    }),
  ]);

  // Search results are leads, not evidence: the pages are fetched and read (D192). Own-site pages are covered by collector A.
  const toFetch = roundRobin(search.items.filter((i) => !own(i.url)), 12);
  const pages = await runNeed({
    need: "press_pages",
    collector: c,
    minimum: Math.min(5, toFetch.length || 1),
    usable: (it) => textAtLeast(300)(it) && mentions(it, t),
    layers: [() => toFetch.map((u) => webFetch(env, "press_pages", u)), () => toFetch.map((u) => plainGet(env, "press_pages", u))],
  });
  return { collector: c, needs: [jobs, filings, search, pages] };
}

// ---------- C: what buyers say ----------

function lowStar(it: EvidenceItem): boolean {
  const r = Number(it.meta.rating);
  if (Number.isNaN(r)) return true;
  return it.meta.rating_scale === "10" ? r <= 6 : r <= 3;
}

/** Threads by job seekers (interviews, offers, pay) say nothing about buyers (Databricks run, 2026-10-28). */
export function jobSeekerThread(it: EvidenceItem): boolean {
  const community = String(it.meta.community ?? "").toLowerCase();
  if (/(faangjobs|levels_?fyi|cscareerquestions|offerengineering|experienceddevs|jobs|interview|recruit|salary)/.test(community)) return true;
  return /\b(interview(s|ing)?|offer|onsite|recruiter|salary|compensation|tc|hiring process|new grad|internship)\b/i.test(it.title ?? "");
}

export async function collectBuyersSay(d: ResearchDeps, t: CompanyTarget): Promise<CollectorOutput> {
  const { env } = d;
  const c = "buyers_say" as const;
  const review = (it: EvidenceItem) => within(it, env.today, 365) && textAtLeast(40)(it) && lowStar(it);
  const g2Slug = t.g2_url ? /products\/([^/]+)/.exec(t.g2_url)?.[1] ?? null : null;
  const specs: NeedSpec[] = [
    {
      need: "g2_reviews",
      collector: c,
      minimum: 10,
      usable: review,
      keep: 25,
      layers: [
        () => (t.g2_url ? [g2Reviews(env, "g2_reviews", t.g2_url)] : []),
        () => (t.g2_url ? [g2ReviewsFallback(env, "g2_reviews", t.g2_url)] : []),
        () => (g2Slug ? [g2ReviewsThird(env, "g2_reviews", g2Slug)] : []),
      ],
    },
    {
      need: "capterra_reviews",
      collector: c,
      minimum: 10,
      usable: review,
      keep: 20,
      layers: [() => (t.capterra_url ? [capterraReviews(env, "capterra_reviews", t.capterra_url)] : []), () => (t.capterra_url ? [softwareReviews(env, "capterra_reviews", t.capterra_url, "Capterra")] : [])],
    },
    {
      need: "trustradius_reviews",
      collector: c,
      minimum: 10,
      usable: review,
      keep: 15,
      layers: [() => (t.trustradius_url ? [trustRadiusReviews(env, "trustradius_reviews", t.trustradius_url)] : []), () => (t.trustradius_url ? [softwareReviews(env, "trustradius_reviews", t.trustradius_url, "TrustRadius")] : [])],
    },
    {
      need: "reddit",
      collector: c,
      minimum: 5,
      usable: (it) => mentions(it, t) && within(it, env.today, 365) && !jobSeekerThread(it),
      keep: 20,
      layers: [
        () => [reddit(env, "reddit", [t.name, `${t.name} alternative`]), googleSearch(env, "reddit", [`site:reddit.com "${t.name}"`, `site:reddit.com "${t.name}" alternative OR switched OR pricing`], { afterDays: 365 })],
        () => [redditLite(env, "reddit", [t.name, `${t.name} alternative`])],
      ],
    },
    { need: "hacker_news", collector: c, minimum: 1, usable: (it) => mentions(it, t) && textAtLeast(40)(it), keep: 15, layers: [() => [hackerNews(env, "hacker_news", t.name)]] },
  ];
  return { collector: c, needs: await Promise.all(specs.map(runNeed)) };
}

// ---------- D: people at the company (kept, private to the user, D190) ----------

/** Seniority order for choosing whose posts to read (code). Lower is more senior. */
export function seniorityRank(title: string | null): number {
  const t = (title ?? "").toLowerCase();
  if (/\b(cmo|chief marketing|founder|ceo|president)\b/.test(t)) return 0;
  if (/\b(svp|evp|vp|vice president)\b/.test(t)) return 1;
  if (/\bhead of\b/.test(t)) return 2;
  if (/\b(senior director|director)\b/.test(t)) return 3;
  if (/\b(group|principal|lead)\b/.test(t)) return 4;
  if (/\b(senior|sr\.?)\b/.test(t)) return 5;
  return 6;
}

export const PEOPLE_TITLES = [
  "Chief Marketing Officer",
  "VP Marketing",
  "VP Product Marketing",
  "Head of Product Marketing",
  "Director of Product Marketing",
  "Group Product Marketing Manager",
  "Senior Product Marketing Manager",
  "Head of Demand Generation",
  "Director of Demand Generation",
  "Growth Marketing",
];

/** People to map, sized to the team (D190: 2 to 15 per company). */
export function peopleTarget(employeeCount: number | null): number {
  if (employeeCount === null) return 8;
  if (employeeCount < 200) return 5;
  if (employeeCount < 1000) return 8;
  if (employeeCount < 5000) return 12;
  return 15;
}

/** The people list for a company page: leaders and the marketing team, most senior first, sized to headcount, plus up to 3 recruiters (code; D190, D196). */
async function findPeople(env: ToolEnv, t: { name: string; linkedin_url: string; employee_count: number | null }) {
  const slug = /company\/([^/]+)/.exec(t.linkedin_url)?.[1] ?? t.name;
  const max = peopleTarget(t.employee_count);
  const [found, rec] = await Promise.all([companyPeople(env, t.linkedin_url, slug, PEOPLE_TITLES, max), companyRecruiters(env, t.linkedin_url, 3)]);
  const people = [...found.people].sort((a, b) => seniorityRank(a.title) - seniorityRank(b.title));
  return { people, max, found, rec };
}

/**
 * People only (D211): the company page from the homepage links, its headcount, then the people list. The contacts
 * step uses it when no people are saved for a company; none of the post collection or reading of full research runs.
 */
export async function lookupPeople(d: ResearchDeps, name: string, domain: string): Promise<{ people: Person[]; note: string; costUsd: number }> {
  const home = await homepage(d.env, domain);
  const url = socialLinks(home?.links ?? []).linkedin_url;
  if (!url) return { people: [], note: "LinkedIn company page not found", costUsd: home?.costUsd ?? 0 };
  const li = await linkedinCompany(d.env, url);
  const { people, max, found, rec } = await findPeople(d.env, { name, linkedin_url: url, employee_count: li.employee_count });
  const errors = [found.error && `people: ${found.error}`, rec.error && `recruiters: ${rec.error}`].filter(Boolean).join("; ");
  return {
    people: [...people, ...rec.people],
    note: `${people.length} of up to ${max} people found with ${found.tool}; recruiters found: ${rec.people.length}${errors ? ` (errors: ${errors})` : ""}`,
    costUsd: (home?.costUsd ?? 0) + li.costUsd + found.costUsd + rec.costUsd,
  };
}

export async function collectPeople(d: ResearchDeps, t: CompanyTarget, postsFor = 6): Promise<CollectorOutput & { people: Person[]; recruiters: Person[]; peopleNote: string }> {
  const { env } = d;
  const c = "people" as const;
  if (!t.linkedin_url) {
    const absence = "searched no tool (LinkedIn company page not found on the homepage): nothing found";
    const empty = (need: string): NeedResult => ({ need, collector: c, minimum: 1, items: [], attempts: [], absence });
    return { collector: c, needs: [empty("people_posts"), empty("people_profiles"), empty("people_comments")], people: [], recruiters: [], peopleNote: "LinkedIn company page not found" };
  }
  const { people, max, found, rec } = await findPeople(env, { name: t.name, linkedin_url: t.linkedin_url, employee_count: t.employee_count });
  const leaders = people.slice(0, postsFor);
  const recent = (it: EvidenceItem) => within(it, env.today, 183) && textAtLeast(80)(it);
  const [posts, profiles, comments] = await Promise.all([
    runNeed({ need: "people_posts", collector: c, minimum: 3 * Math.max(1, leaders.length), usable: recent, layers: [() => (leaders.length ? [personPosts(env, "people_posts", leaders)] : []), () => (leaders.length ? [personPostsFallback(env, "people_posts", leaders)] : [])] }),
    runNeed({ need: "people_profiles", collector: c, minimum: leaders.length || 1, usable: textAtLeast(40), layers: [() => (leaders.length ? [personProfiles(env, "people_profiles", leaders)] : []), () => (leaders.length ? [personProfilesFallback(env, "people_profiles", leaders)] : [])] }),
    runNeed({ need: "people_comments", collector: c, minimum: 1, usable: recent, keep: 15, layers: [() => (leaders.length ? [personComments(env, "people_comments", leaders.slice(0, 3))] : [])] }),
  ]);
  const note = `${people.length} of up to ${max} people found with ${found.tool}${found.error ? ` (error: ${found.error})` : ""} (team size ${t.employee_count ?? "unknown"}); posts and profiles read for the ${leaders.length} most senior, comments for the top 3; recruiters found: ${rec.people.length}${rec.error ? ` (error: ${rec.error})` : ""}`;
  return { collector: c, needs: [posts, profiles, comments], people, recruiters: rec.people, peopleNote: note };
}

export function absences(outputs: CollectorOutput[]): string[] {
  return outputs.flatMap((o) => o.needs.filter((n) => n.absence).map((n) => `${n.need}: ${n.absence}`));
}

export type { CallContext };
