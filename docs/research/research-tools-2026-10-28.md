# Research tools by data need (tested 2026-10-28)

Tool selection for the research collectors (D187 to D189). Apify actors were each run once on Vanta (vanta.com) with
about 5 items, approved by Manish as small test runs (cap $3). Estimated total spend about $0.52 (people data added later the same day) (published per-event
prices times items; Apify's run response gave no billed amount, so not verified against the console). Samples with
personal fields removed are in the session scratchpad only, not in the repo.

Code = our own code (deterministic, D187). LLM = Claude reads or judges. Page fetching is Apify and code only; Claude reads what they return and never fetches pages itself (D192). Claude web search is used only to discover URLs (press, funding, "vs" pages), which are then fetched by the tools. Each need has ordered layers; an empty layer
falls through to the next. Where a free or official source and an Apify search reach different material, both run together as layer 1 and code merges and de-duplicates the results (D193); where two actors read the same source (two G2 scrapers), the second runs only when the first fails or is empty; when every layer is empty the collector records "searched X, Y, Z: nothing found" (absence can
itself be a symptom, KB §Q6 "missing from shortlist channels"). Nothing is invented to fill a gap.

Top-up rule (D194): when layer 1 works but returns fewer usable items than the minimum below, layer 2 runs as well and
code merges and de-duplicates the results (then layer 3 if still short). Usable means after code filters: date window,
star filter, right company, enough text. Minimums (starting values, to tune after the sandbox run):

| Data need | Minimum usable items |
|---|---|
| G2, Capterra, TrustRadius reviews | 10 per site, last 12 months |
| LinkedIn, Google, Meta ads | 5 per library |
| Press and discovery search | 5 dated sources |
| Site sections | 5 pages |
| Reddit | 5 relevant threads |
| LinkedIn company posts | 5, last 6 months |
| LinkedIn company page (team size, numeric id, specialties) | harvestapi/linkedin-company ($0.004) | none | record "not found" | Tested 2026-10-28 on Vanta: id 35462987, 1,993 employees, specialties, tagline |
| People at the company by title | 2 (team sizing sets the target, up to 15, D190) |
| People's recent posts | 3 per person, last 6 months |
| People's comments (what leaders respond to) | harvestapi/linkedin-profile-comments (6 months) | none | none | Tested 2026-10-28: 5 comments for one leader; the posts commented on showed team changes (a promotion to Director of Product Marketing, the PMM team's members) and events |
| Recruiters (outreach, not evidence) | harvestapi/linkedin-profile-search (current company, function 12 Human Resources, recruiter titles) | none | none | Tested 2026-10-28: the HR function filter found Vanta's Head of Talent Acquisition and People team (95 HR profiles). Search page costs $0.10 |
| X posts | 10, last 6 months |
| YouTube | 3, last 12 months |

Single pages, Wayback, filings and Hacker News have no minimum: they either return the item or not.

| Data need | Layer 1 | Layer 2 | Layer 3 | Test result and notes |
|---|---|---|---|---|
| Single pages and PDFs (homepage, pricing, product, docs, assets) | apify/web-fetch ($0.0015/page) | apify/website-content-crawler (cheerio, compute-priced) | code: plain HTTP GET (no bot-check workarounds) | Worked. PDF text returned (69k chars). Pricing pages need cleanup: repeated table image tags (528 lines on Vanta) |
| Site sections (customers, resources, blog) | apify/website-content-crawler (cheerio, depth 1, 5 pages) | apify/web-fetch per sitemap URL | code: sitemap.xml parse, then plain HTTP GET | Worked: clean markdown with dates. PDF extraction through the crawler not verified |
| Wayback 12 and 6 months | Internet Archive availability and CDX APIs (code, free) | none | record "no snapshot" | Probed 200 (official docs) |
| Job postings | Run together (D193): Greenhouse, Lever, Ashby APIs (built) + Apify job actors (built: Indeed, Google Jobs); merged and de-duplicated in code | careers page via apify/web-fetch | Claude web search to find the careers URL | ATS feeds in production. Apify adds roles posted on other ATSs (Workday, iCIMS) and reposts. Cost about $0.19 per company (D172 estimate), daily cap 40 runs per board. LinkedIn job listings stay excluded (D15, D190; confirmed by Manish 2026-10-28) |
| Filings (public and private) | SEC EDGAR: ticker list, then submissions API (code, free, 10 req/s, SEC_USER_AGENT) | EDGAR full-text search on Form D for private companies (undocumented endpoint), then submissions API; Form D amounts read from the raw XML | record "no filings" | Tested 2026-10-28: Snowflake 12 filings; Databricks 4 Form D (latest $5B offering, $4.99B sold, first sale 2026-08-12). Exact name match only ("Vanta Holdings" is not Vanta) |
| Press, funding, changelog, team size, industry trends, "vs" pages | Run together (D193): Claude web search + apify/google-search-scraper (date filter, US); URLs merged and de-duplicated in code, then each page fetched with apify/web-fetch | company newsroom and blog via apify/website-content-crawler | record "searched: nothing found" | Google search tested 2026-10-28 on Vanta, 2 queries: 9 dated results each, about $0.005. Noise: same-name companies (Vanta Holdings, a Tracxn seed-stage Vanta), AI share pages and spam; code drops results that name neither the company nor its domain, and Google's date can be a crawl date, so the claim date comes from the page |
| LinkedIn ads | silva95gustavo/linkedin-ad-library-scraper (company URL input) | memo23/linkedin-ads-scraper with the numeric company id from harvestapi/linkedin-company | scrapesage/linkedin-ad-library-scraper by advertiser name, exact-name filter in code | All worked. scrapesage by company URL turns the slug into a name ("vanta security") and finds nothing; by name it returns lookalikes (Vantage, Vantage Office), so code keeps exact names only. Drop thought-leader member fields |
| Google ads | scrapesage/google-ads-transparency-scraper (domain input) | silva95gustavo/google-ads-scraper | none | Worked, but image creatives only: dates, duration, regions; no ad text or landing URL. OCR option untested |
| Meta ads | curious_coder/facebook-ads-library-scraper (min 10 results; keyword "domain") | apify/facebook-ads-scraper (page id) | none | Both worked. Dynamic ads: read snapshot.cards[]. Drop creator-profile fields |
| G2 reviews | factden/g2-reviews-scraper (1-3 stars, date filter, pros/cons, switched-from) | automation-lab/g2-scraper | memo23/g2-scraper (slow, cached) | All worked. Drop reviewerName. Flag incentivized reviews |
| Capterra reviews | zen-studio/capterra-reviews-scraper (star filter, switching reasons) | lergassy/software-reviews-scraper (unfiltered, filter in code) | none | Worked. No date filter: drop reviews older than 12 months in code. Names also appear in vendor responses |
| TrustRadius reviews | solidcode/trustradius-review-scraper (includeReviewerInfo false; cap items in code) | lergassy/software-reviews-scraper | none | Worked; thin coverage (13 reviews for Vanta) |
| Reddit | Run together (D193): harshmaur/reddit-scraper + apify/google-search-scraper with site:reddit.com (finds older, high-ranking threads) | trudax/reddit-scraper-lite (strip /u/ names from text; check relevance) | record "searched: nothing found" | Both actors worked. Drop author fields; filter bots and off-topic name clashes |
| Hacker News | Algolia HN API (code, free, 10k req/hour) | none | none | Official docs; sparse for most B2B SaaS |
| LinkedIn company posts | harvestapi/linkedin-company-posts (no cookies, repost filter) | apimaestro/linkedin-company-posts (strip query string, timezone) | company blog and newsroom | Both worked. Drop tagged-profile fields |
| People at the company by title (D190; count sized to team: 5, 8, 12 or 15 by headcount) | harvestapi/linkedin-company-employees (jobTitles filter, structured title and start date, location filter) | apimaestro/linkedin-company-employees-scraper-no-cookies (simple title term only) | none | Both worked, no cookies. Vanta: 37 marketing matches (VP Marketing, CMO, Group PMMs, growth heads). harvestapi returns internal-id profile URLs. No recruiters found: needs a separate run with the HR function filter (untested) |
| People's profiles | harvestapi/linkedin-profile-scraper (many per run, full job history) | apimaestro/linkedin-profile-detail (includeEmail false) | none | Both worked. About sections often empty or stale (one still described a past employer). constructive_calm/linkedin-profile-pro (profile + posts + articles) tested 2026-10-28: returned an empty profile, not used |
| People's recent posts | harvestapi/linkedin-profile-posts (date filter, per post) | apimaestro/linkedin-profile-posts (no date filter: drop old posts in code; strip rcm= from URLs) | none | Both worked. Drop company reposts by author type. Some people post rarely (one had none in 6 months) |
| X posts | apidojo/tweet-scraper (filter retweets) | kaitoeasyapi tweet scraper (min 20) | none | Both worked. Drop retweet authors and mentions |
| YouTube | streamers/youtube-scraper (full description, ISO date) | streamers/youtube-channel-scraper (titles only) | none | Both worked |

Personal data rule for every adapter: keep what was said, when, the rating, and the speaker's role and company size;
drop names, usernames, ids, avatars and profile URLs, including names inside free text (Reddit bodies, vendor
responses). Testimonials the company published on its own site are kept as published and cited.
