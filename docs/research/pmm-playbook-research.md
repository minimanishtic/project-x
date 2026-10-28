# PMM Job Hunt Agent — Research Knowledge Base

Oct 6, 2026 · @Manish Dwivedi

## How to read this doc

This doc is the knowledge base behind a job-hunt agent for B2B SaaS product marketers. Every claim has an evidence grade, and anything that fails the bar is left out or marked so the agent never treats it as fact.

### Evidence grades

| Grade | Meaning | What counts | How the agent uses it |
| --- | --- | --- | --- |
| A: Verified (primary) | Taken straight from the original source | Government labor data (BLS, ONS), company filings, original survey reports with a published method and sample size, official job postings, platform docs, first-hand statements from named practitioners in the role | States it as fact |
| B: Supported (secondary) | Reported by a credible secondary source that cites its data, or matched by two or more independent sources | Trade press citing data, analyst summaries, recruiter or hiring-manager accounts that agree with each other | States it as fact, with the source |
| C: Inferred (common sense) | No direct source, but follows clearly from A/B evidence or settled industry practice | Logical consequences of verified facts | States it as guidance, not data |
| X: Unverified (excluded) | No source, unclear method, or a conflict of interest that can't be separated from the claim | Uncited stats, vendor "studies" with no method, viral posts | Left out of answers; listed once under "Claims rejected" when they are common enough that the agent should know to ignore them |

### Source-filtering rules

1. **Affiliate and listicle content:** pages that rank tools, courses or certifications and earn a commission on them are not used as evidence for their own recommendations.
2. **Vendor and sponsored research:** a vendor's survey counts as B at most, and only when it publishes its sample size and method. Findings that conveniently sell the vendor's product are marked.
3. **Social media:** a post counts only when its author can be shown to be a practitioner in the relevant role (current or past PMM, PMM leader, recruiter or hiring manager). Single anecdotes are grade C at most. A pattern repeated across many independent practitioners can reach B.
4. **Recency:** job-market claims older than 24 months are flagged, because the PMM market changed a lot between 2022 and 2026.
5. **Numbers:** a figure is used only when its source, date, sample and geography can be named. Otherwise it is dropped or rounded to a direction ("rising", "most").

### Format of each answer

Each entry has: the question; a short answer up front; the detailed answer, with its grade beside each claim; **Claims rejected** (common noise and why it was dropped); **Agent rules** (the logic the agent should take from the answer); and the sources actually opened.

## Question index

Each question gets a row here once it has an answer, with its overall confidence.

| # | Question | Overall confidence | Main evidence |
| --- | --- | --- | --- |
| 1 | Types of PMM jobs and a strong candidate's background for each | High for families 1, 3, 5, 6 and 7; medium for 2, 4, 8 and 9; low for Growth/PLG | About 120 live postings (Jul–Oct 2026), GitLab handbook, about 25 PMM leader posts, Reddit and Sharebird |
| 2 | Which moves between types, stages and motions work or rarely do | High for the principles, big co→startup and SE→PMM; medium for motion switches; low for CI→PMM and technical→core | Fit-vs-pedigree and startup-pay research (HBS, Organization Science), 144 postings tallied by stage, Sharebird leaders, about 45 credible LinkedIn/X posts, Reddit first-hand accounts |
| 3 | What a PMM, Senior PMM and Director must each show to get hired | High for PMM and Senior; medium for Director (n=30 postings); low for down-levelling | 218 level-tagged postings, GitLab and PMA ladders, about 15 Sharebird leaders, about 14 hirer posts, Reddit interview accounts |
| 4 | Public signs a company needs PMM help before posting; recency; misleading signs | Medium for the hiring burst and for funding and launches being weak alone; low-to-medium for exec hire and acquisition (directional); low for decay windows | Backtest of 30 posting vs 16 non-posting companies, funding-lag and posting-life data, Greenhouse ghost-job data, about 25 hirer and practitioner posts |
| 5 | A 60-minute outside-in GTM read; underrated vs overrated sources | High for the order, job postings, filings and review-star bias; medium for traffic-estimator error size; low for ad libraries and BuiltWith | Field test on Attio, Vanta and Datadog (35 logged source checks), review and traffic accuracy studies, the FTC rule, about 15 practitioner workflows |
| 6 | PMM problems visible from outside vs ones that usually turn out wrong inside | High that symptoms are visible and causes aren't; medium on the specific misreadings (vendor-heavy loss data); no evidence on how interview critiques land | Gartner (632 buyers) and 6sense (about 4,000) buyer data, win/loss vendor data, the JOLT research, Dunford/MKT1/Fletch teardowns, Clay and Sharebird inside accounts, about 10 practitioner posts |
| 7 | What can never be judged from outside; evidence bar (sources, recency, what doesn't count) | High for the never-claim list and sourcing rules (formal standards); high for the pricing, homepage and job-posting recency windows (measured); medium for the review window (inferred) | ICD 203/206, Admiralty code, Reuters handbook, triangulation and Tetlock; Wayback changes for 16 companies, a G2 vs official check (7), survival of 6,255 postings; about 10 hirer accounts |
| 8 | The one artifact to build so a target company remembers you | Medium for format, length and delivery (research plus hirer preferences); medium for build time (one timed build); low for outcome, since no verified PMM hire-from-teardown case was found | Sackett 2022, ResumeGo, outreach and reading-behaviour data, about 15 hirer accounts, a timed Vanta EMEA build with live re-verification |
| 9 | Presenting conclusions without internal data so they're neither arrogant nor vague | High for the hedge, confidence and question rules (peer-reviewed, several replicated); medium for framing against ambition (extrapolated); low for direct hirer evidence on tone | Gaertig & Simmons, Durik, Blankenship & Holtgraves, Oba & Berger, van der Bles, Tenney, Brooks, Huang, Yeager; AR 25-50, Minto, CIA Primer, IPCC, NVC; Sharebird, Reddit and Ask a Manager hirer accounts |
| 10 | How the artifact and presentation change by PMM level, and for demand gen and growth | High for the posting differences (315 postings); medium for the level variants (hirer evidence B/C); medium for growth observability (2-company field test); low for the demand gen head bucket (n=11) | 218 PMM + 97 demand gen and growth postings, SaaStr/Lemkin, First Round/Spivak, Sharebird VP PMMs, Vanta and Attio growth field test with ad libraries via Apify |
| 11 | Strong public examples; what reads as AI vs own thinking | High that detection by feel and detectors is unreliable (peer-reviewed); medium for hirer tells and own-thinking signals (B); medium for the examples list (12 checked, but no open candidate take-home exists) | Jakesch, Clark, Kobak, Reinhart, Doshi, Liang, Krishna, Weber-Wulff, OpenAI's withdrawn classifier; employer policies (Anthropic, Zapier, GitLab, Klaviyo, Coder); 357-posting AI-policy tally; about 15 hirer accounts; 12 vetted public examples |
| 12 | Outreach that gets replies vs ignored; public teardowns of target companies | High for who to contact and referral value (field experiments and labour data); medium for message rules (B accounts plus platform data); medium-low for public teardowns (37-post field study, survivorship bias) | Rajkumar (Science), Brown/Setren/Topa, Burks, Philadelphia Fed, Milkman, Mill (QJE), Bohns, LinkedIn InMail data; about 40 job-seeker and hirer accounts; 37 teardown posts with company-response coding |
| 13 | Where laid-off PMMs waste time; what to delegate vs keep | High for time use, volume vs quality, interventions and duration effects (peer-reviewed); high for platform rules and severance law (primary); medium for PMM-specific time sinks (Reddit accounts, B) | Krueger & Mueller, van Hooft meta-analysis, Liu meta-analysis, Belot RCT, Kroft, BLS A-36, Paul & Moser; LinkedIn, Indeed, Workable and Greenhouse rules; EEOC/OWBPA; Wiles field experiment; about 40 laid-off PMM accounts with 15 funnels |
| Part 3 | Founder review notes (2026-10-20; R6 to R8 2026-10-28): social and review symptoms, funding, layoffs, specialist recruiters, cold-email hooks | Rulings: not graded. Layoffs: low (no source measures PMM hiring after layoffs). Cold-email hooks: medium for observation hooks and subject length, as sales-email proxy only | Manish's review (D149, D150); Revelio, Challenger, Visier, Careerminds; Gong Labs, Hunter, Belkins, Lavender, AiSDR |

## Part 1: Playbook questions for a senior B2B SaaS product marketer

Q1–Q13 answer the candidate-side questions, completed 7 Oct 2026. The direct hiring manager's view is already covered throughout Part 1. Part 2 focuses entirely on the HR and recruiter view.

## Q1. How do product marketing jobs split into types, and what does a strong candidate look like for each?

**Short answer.** In B2B SaaS, product marketing (PMM) jobs fall into nine job families and are placed on two axes: *mandate* (upstream strategy vs downstream execution) and *company scale*. Most PMM jobs are generalist core or founding roles, because most PMM teams are small. The specialist families (technical, industry, competitive intelligence, launch, pricing) appear mainly at larger companies. "AI PMM" is not a separate family. It is a product scope plus a baseline skill that 2026 postings now expect everywhere.

### Why there is no single official taxonomy

No published framework with a stated method exists (C, from an exhaustive search). Practitioner frameworks split along different lines: by GTM motion ([Carney, 2025](https://customerfocus.substack.com/p/3-product-marketing-archetypes-every)), by persona ([Sharebird practitioners](https://sharebird.com/h/product-marketing/q/what-differentiates-a-technical-product-marketer-vs-nontechnicaltraditional-product-marketers)), by stakeholder ([Sauvage, CMO, Sep 2026](https://www.linkedin.com/posts/julien-sauvage_ive-worked-with-a-lot-of-product-marketers-activity-7511066138043265024-Nn3P)) or by personality ([PMA "8 archetypes"](https://www.productmarketingalliance.com/the-8-archetypes-of-a-product-marketer/), rejected below). The taxonomy here is therefore built bottom-up from primary evidence: company job architecture ([GitLab handbook](https://handbook.gitlab.com/job-families/marketing/vice-president-of-product-marketing/), updated Mar 2026), about 120 live PMM-adjacent postings from roughly 30 B2B software companies (Jul–Oct 2026, of which about 45 were read in full), and hiring posts from named PMM leaders. **Sample caveat:** the postings skew toward large, infrastructure and AI companies (Stripe, Datadog, Snowflake, Anthropic, OpenAI, Databricks). Mid-market and early-stage roles are under-represented.

### Scale decides how specialised the job is

- 80% of product marketers work in teams of 1–5 people ([PMA State of Product Marketing 2024](https://www.productmarketingalliance.com/state-of-product-marketing-2024/)), and 44.3% of teams have 1–2 people ([PMA 2025](https://www.productmarketingalliance.com/state-of-product-marketing-report-2025/); the sample size is not public). **B**
- Specialist teams appear as the org grows. GitLab's VP runs four teams: product marketing, technical marketing, competitive intelligence & market research, and customer insights. Solution, industry and regional marketing appear only at Sr Director scope ([GitLab](https://handbook.gitlab.com/job-families/marketing/product-marketing-management/)). **A** for GitLab.
- Practitioners agree: at smaller companies, "1 PMM own\[s\] everything" (a PMM recruiter, [r/ProductMarketing, Jun 2026](https://www.reddit.com/r/ProductMarketing/comments/1tn9kk7/)), while large companies are posting dedicated CI and technical roles right now (postings below). **B**

### The mandate axis: upstream vs downstream

Regardless of job family, hiring leaders separate *upstream* PMM (positioning, category, influencing the roadmap) from *downstream* PMM (launches, sales assets, enablement). They also disagree on whether one person can do both. **B** (4+ independent leaders)

- Sauvage (CMO, ex-Gong and Clari) names three buckets, each defined by its main stakeholder. "Sales PMM" serves the CRO. "Product PMM" serves the CPO. "Strategy/Company PMM" serves the C-suite. [Sep 2026](https://www.linkedin.com/posts/julien-sauvage_ive-worked-with-a-lot-of-product-marketers-activity-7511066138043265024-Nn3P)
- Rodian, a PMM leader, argues: "One person can't hold both the upstream and the downstream." [Apr 2026](https://www.linkedin.com/posts/kammaluiserodian_a-product-marketer-can-handle-it-all-let-activity-7449739513033195520-sz9g)
- An Affirm GTM leader's interview test for upstream PMMs asks what product decision changed because of PMM. [Sep 2026](https://www.linkedin.com/posts/agustinasacerdote_product-marketing-is-more-effective-when-activity-7508914759325638656-SfT4)

### The nine job families

Grades: **A** = primary (a posting or handbook, true for that employer), **B** = two or more independent credible sources agree, **C** = inference. Years of experience are taken from postings and apply to senior IC level.

| # | Job family | What it owns | Where it exists | Strong candidate background | Evidence |
| --- | --- | --- | --- | --- | --- |
| 1 | **Core / product-line PMM** | Positioning, messaging, launches and enablement for one product line, plus a share of CI and pricing input | Every company. This is the bulk of postings (about 26 of the roles read). | 5–8+ yrs of B2B PMM; prior experience in the **same product category** (e.g. Datadog wants APM, logs or infra monitoring); a launch track record. GitLab's ladder: 3–4 yrs (P3), 6 yrs with 4 in PMM (P4), 7+ with 5+ (P5), 9+ with 7+ (P6). | A ([GitLab ladder](https://handbook.gitlab.com/job-families/marketing/product-marketing-manager/), [Datadog](https://careers.datadoghq.com/detail/8113654/?gh_jid=8113654), [Gong](https://job-boards.greenhouse.io/gongio/jobs/4647899006)) |
| 2 | **Founding / first PMM (0→1)** | Standing up the function: ICP, positioning, first launches, sales narrative | Seed to Series B | A generalist who has built from scratch, not only run an existing machine; strong writing samples; comfortable in upstream meetings | B ([Town hiring post](https://www.linkedin.com/posts/kendall-57821317_product-marketing-manager-activity-7475009454124748800-pYDR), [Grominsky](https://www.linkedin.com/posts/tamaragrominsky_what-makes-you-different-from-every-other-activity-7453065295704961024-799U), [Kramer on generalists](https://maven.com/articles/emily-kramer)) |
| 3 | **Technical / platform PMM** (includes Technical Marketing Engineer and "PMM Engineer") | Practitioner-persona content: demos, reference architectures, benchmarks, technical battlecards, API and dev-tool launches | Infra, security, data, AI and dev-tool companies; often its own team at scale | Feeder roles: **sales or solutions engineer, solutions architect, DevRel, software engineer, technical PM**. Needs a portfolio of technical assets (demos, diagrams, blogs), hands-on stack fluency (e.g. Kubernetes, SQL, cloud), and in 2026 hands-on AI and agent building. Typically 6–10 yrs. | A (MongoDB: 7–10 yrs, "technical sales, developer relations, or software development" encouraged, [posting](https://www.mongodb.com/careers/job/?gh_jid=8121863); [Wiz](https://www.wiz.io/careers/job/4439983006/senior-technical-product-marketing-manager); [Snowflake PMM Engineer](https://jobs.ashbyhq.com/snowflake/ab43c4b4-49d0-4f15-b970-ecfc561ee145)) + B (12+ hiring leaders on LinkedIn and X; [Sharebird career paths](https://sharebird.com/h/product-marketing/q/whats-a-typical-career-path-for-a-technical-product-marketer)) |
| 4 | **Developer marketing** | Developer audience growth, community, docs-adjacent content; often sits beside DevRel | Developer-first and API companies | Usually closer to engineering than marketing: about 10 yrs as a software engineer (Datadog DevRel), 10+ yrs in developer or technical marketing (OpenAI), 8+ yrs DevRel (Twilio) | A ([OpenAI](https://jobs.ashbyhq.com/openai/98eec6be-1d69-406d-88ba-3cb43f3fcbd7), [Datadog](https://careers.datadoghq.com/detail/7985840/?gh_jid=7985840)) |
| 5 | **Solutions / industry / segment / regional PMM** | Packaging the product for one vertical, buyer or region | Mid-to-late stage; at GitLab only at Sr Director scope | 7–8+ yrs, plus having **worked in or sold into that vertical**. Anthropic asks for experience with "health system, pharma, payer buyers" (healthcare), knowledge of how CISOs buy (cyber) and 2 yrs marketing to the public sector. | A ([Anthropic](https://job-boards.greenhouse.io/anthropic/jobs/5420245008), [Databricks](https://databricks.com/company/careers/open-positions/job?gh_jid=8702736002), [Ramp](https://jobs.ashbyhq.com/ramp/2e07fb9f-fefd-44a4-a6ef-235b4e567432)) |
| 6 | **Competitive & market intelligence** | Competitor tracking, win/loss, market research, sometimes pricing intelligence | A dedicated role at large companies; folded into core PMM at smaller ones | 8+ yrs across CI, technical strategy, PM or market research. Datadog wants someone comfortable reading architecture diagrams and changelogs who also knows the legal and ethical limits of CI. Stripe accepts an MBA or top-tier consulting or strategy background. Owning win/loss is universal. | A ([Datadog Head of CI](https://careers.datadoghq.com/detail/8054420/?gh_jid=8054420), [Stripe](https://stripe.com/jobs/search?gh_jid=8036235), [Intercom](https://job-boards.greenhouse.io/intercom/jobs/7232569)) |
| 7 | **Sales-facing PMM vs sales enablement** | Sales-facing PMM: decks, battlecards, talk tracks for the CRO's org. Enablement: delivering training and programs. | Sales-led companies | Sales-facing PMM: a PMM, SE or security/cloud GTM background ([cybersecurity Head of PMM](https://www.linkedin.com/posts/danilomichelucci_im-hiring-a-product-marketing-manager-activity-7455049691760644096--DxY)). **Enablement is hired from sales**, e.g. Elastic wants 3+ yrs as a top-performing AE plus 2+ yrs in enablement. | A ([Elastic](https://jobs.elastic.co/jobs?gh_jid=8128211)) + B |
| 8 | **Launch / GTM program management** | Running the launch machine across teams: tiering, calendars, readiness | Large companies with many launches | A **program manager or product ops** profile, not a messaging one: 5–10+ yrs, often an MBA, plus AI workflow automation | A ([Snowflake](https://jobs.ashbyhq.com/snowflake/2bbf7e59-74ca-4c33-b501-fef9b1cffc4a), [Okta](https://www.okta.com/company/careers/opportunity/8131237?gh_jid=8131237)) |
| 9 | **Pricing & packaging** | Tiers, packaging, monetization | In the sample, mostly **outside PMM** (strategy, finance, product). Stripe is the only one with it inside PMM. | Management consulting (Stripe: 5–7 yrs), PM or monetization (PagerDuty: 10+ yrs). For most PMMs this is a skill inside core PMM, not a job family to target. | A ([Stripe](https://stripe.com/jobs/search?gh_jid=7832098), [PagerDuty](https://job-boards.greenhouse.io/pagerduty/jobs/5841387004)) |

**Thin evidence, not counted as families:** *Growth/PLG PMM.* No posting in the sample used that title. Growth sits outside PMM (e.g. Elastic's Head of Growth), and only one opinion piece argues for it ([Carney](https://customerfocus.substack.com/p/3-product-marketing-archetypes-every)). *Partner/ecosystem* (2 Braze postings) and *customer/advocacy marketing* (GitLab's Customer Insights team) exist but are rare. **C**

### Signals that cut across every family in 2026

- **AI fluency is a baseline requirement, not a specialty.** Okta calls it "an expectation of the role, not a nice-to-have". Anthropic, GitLab, Ramp and Snowflake ask for something similar, and four or more hiring leaders on LinkedIn name it. AI appears as a product scope (Snowflake AI/ML, Databricks AI, Zscaler Agentic AI), not as its own family. **A/B**
- **PMM is rarely an entry-level job.** Most postings ask for 5–10+ yrs, and very few ask for 2–3 (Klaviyo and Stripe Commerce were the exceptions). Community threads agree. **A/B**
- **Most PMMs moved in from another role:** product, sales, customer success, content, consulting. This comes from many independent Reddit posters plus the [PMA 2020 survey](https://www.productmarketingalliance.com/what-the-pmas-state-of-product-marketing-2020-report-means-for-you/) (56% did not set out to be PMMs; about 2,000 respondents, dated). **B**
- **Emerging hybrid titles:** "Product Evangelist" (Gamma) and "Product Marketing Engineer" (ClickHouse) blend PMM, content and DevRel ([Kramer, May 2026](https://www.linkedin.com/posts/emilykramer_everyones-coming-up-with-new-job-titles-activity-7456073755073830912-S4mT)). Treat these as variants of family 3 or 4. **B**

### Claims rejected

| Claim seen | Why it was dropped |
| --- | --- |
| PMA's "8 archetypes" (Storyteller, GTM Strategist, and others) as job types | No method or sample. They describe working styles, not job families. |
| "Companies are eliminating CI and market-intelligence roles" | Contradicted by live dedicated roles at Datadog, Stripe, Intercom, GitLab and Elastic. True only for small teams. |
| "PMM roles require a CS degree" | Only families 3 and 4 expect CS or a hands-on equivalent. Core PMM postings don't. |
| "AI PMM is the new specialty to target" | Postings treat AI as a product scope and a baseline skill, not a separate family. |
| "32% of PMMs own pricing" (Pragmatic, 2021) | From 2021, published by a training seller, and contradicted by where 2026 pricing roles actually sit. |
| "There is no such thing as developer marketing" (Heavybit, 2020) | Dated. OpenAI, Twilio and Datadog now hire for it as a separate job. |
| Generic SEO and career-site pages listing PMM "types" | No primary data. Replaced by direct posting evidence. |

### Agent rules

1. **Classify each job post into one of the nine families** from its *requirements*, not its title. Feeder-role lists such as SE, DevRel, engineering, Kubernetes or SQL mean family 3 or 4. A named vertical buyer means 5. Win/loss plus research methods means 6. A required AE track record means sales enablement, not PMM. Program management or product ops wording means 8.
2. **Read company scale before matching a specialist.** At startups or PMM teams of 1–5, assume a generalist role (1 or 2) whatever the title says. Steer CI, launch and pricing specialists to large companies.
3. **Score candidate fit on three things:** (a) feeder-role match for the family; (b) same-category domain experience, which postings name explicitly; (c) the mandate fit, upstream or downstream. For family 3, look for a portfolio of technical assets.
4. **Treat AI fluency as a requirement for every 2026 application**, and surface concrete AI-built work, such as systems or automations the candidate built, in the materials.
5. **Don't steer candidates toward pricing-only or growth-PMM jobs as a main target.** Present pricing and P&P as a skill inside core PMM, unless the candidate has a consulting or monetization background.
6. **Flag seniority mismatches.** Under about 5 yrs of B2B PMM is below most posting floors, so look for associate/PMM II roles or adjacent entry routes (technical associate PMM, content or CI to PMM).

## Q2. Which moves between PMM types, company stages and sales motions work, and which rarely do?

**Short answer.** A move works when the candidate's experience matches what the new company needs *now*, and when it changes **one or two variables at a time**: role type, stage, motion or domain. Moves that change everything at once (a new function, a new stage and a new domain, at a new employer) rarely work. Internal transfers are the most reliable bridge into PMM. In 2026 postings, **domain and audience experience is asked for far more often than stage experience**. Hybrid product-led-plus-sales-led experience is the new premium at scale-ups.

### The governing principles

1. **Fit beats pedigree.** Groysberg et al. tracked 20 GE executives who became CEOs elsewhere. Where the new company's strategic need matched their experience (cost control, growth or cycle management), annualised abnormal returns were +14.1%. Where it didn't match, they were −39.8% ([HBS Working Knowledge](https://www.library.hbs.edu/working-knowledge/why-ceos-are-not-plug-and-play)). This is executive data, not PMM data, but it is the closest primary research. **A** (as an analogue). PMM hirers say the same: stage and motion fit beats a brand-name employer ([Balistreri](https://www.linkedin.com/posts/catherine-balistreri_most-first-marketing-hires-at-early-stage-activity-7465393016007041024-4flu), [Kennedy](https://x.com/gregorykennedy/status/1963226221111660974), [Spivak, First Round](https://review.firstround.com/the-playbook-for-hiring-the-right-marketer-at-the-right-time-for-your-startup/)). **B**
2. **Change fewer variables.** "Career switches get harder the more you change at once" ([Hemsworth, Sr Director PMM, Atlassian](https://sharebird.com/h/product-marketing/q/what-do-you-look-for-in-an-application-for-a-pmm-role-from-someone-who-is-coming-from-an-adjacent-field-eg-sales-or-partnerships)). MKT1 calls the biggest first-marketer hiring mistake "too many firsts" and recommends limiting new territory to 1–2 areas ([MKT1](https://newsletter.mkt1.co/p/how-to-hire-your-first-marketer)). **B**
3. **Move internally first.** Sharebird leaders (Klue, Pomerium, Square) and several independent Reddit practitioners recommend switching function inside your current company, then switching company. This applies to SE→PMM, sales→PMM, SMB→enterprise and PMM→PM ([example](https://www.reddit.com/r/ProductMarketing/comments/1kob5jm/)). **B**
4. **Postings block external switchers.** 81 of 112 PMM-titled postings state "X+ years of product marketing". Only about 15 of the 144 postings checked name adjacent backgrounds (PM, SE, DevRel, consulting, growth, CI) as acceptable. **A** (that sample, Jul–Oct 2026)

### What employers ask for about stage and motion

The counts come from 144 deduplicated marketing and PMM postings from about 70 B2B companies (Jul–Oct 2026). Generic "fast-paced" boilerplate is excluded. **A** for those employers.

| Requirement in the posting | Early (Seed–C/D, 23) | Late private (48) | Large / public (73) |
| --- | --- | --- | --- |
| Startup or high-growth experience | 1–2 | 6 | 5 |
| 0→1, first-PMM or "no playbook" framing | 5 | 6 | 6 |
| Big-company experience | 0 | 1 (softened) | 1 |
| Product-led / self-serve experience | 3 | 2 | 1 |
| Enterprise / sales-led experience | 1 | \~4 | \~7 |

Two patterns stand out:

- Startups rarely ask for *big-company* experience. Notion's posting says it "care\[s\] more about your instincts" ([posting](https://jobs.ashbyhq.com/notion/b58ad3ae-5fdd-4a9f-9ef5-0c0f3ebce147)).
- Larger companies are the ones asking for startup or 0→1 experience, e.g. [Anthropic](https://job-boards.greenhouse.io/anthropic/jobs/5385586008) and [Baseten](https://jobs.ashbyhq.com/baseten/9245dd3e-b0b2-4620-a944-1b09e92b2e78). Scale-ups increasingly want **both motions**: Ramp asks for "experience with both product-led and sales-led growth motions" ([posting](https://jobs.ashbyhq.com/ramp/cdc3cb5a-8c6d-4820-86cf-5f9daa2b41fc)).

### Transition by transition

Verdicts: **Works** = usually succeeds with ordinary preparation. **Conditional** = succeeds only when the named conditions hold. **Rarely** = most attempts reported fail or stall.

| Move | Verdict | What makes it work | How it fails | Evidence |
| --- | --- | --- | --- | --- |
| **Big company → first / founding PMM at a startup** | Conditional | Still hands-on, not far removed from IC work. Ideally reported one level below a head of marketing, with broad exposure. Prior experience with the same buying motion (self-serve vs top-down). Takes on the generalist and demand-gen scope willingly. | Process-heavy, rigid playbooks. "Too many firsts." Scope sprawl (hired for positioning, ends up running social and booths). Stage mismatch: many first marketing hires leave within 12–18 months. The founder disengages from positioning. | B ([MKT1](https://newsletter.mkt1.co/p/how-to-hire-your-first-marketer), [Spivak](https://review.firstround.com/the-playbook-for-hiring-the-right-marketer-at-the-right-time-for-your-startup/), [Balistreri](https://www.linkedin.com/posts/catherine-balistreri_most-first-marketing-hires-at-early-stage-activity-7465393016007041024-4flu), [Premkumar](https://www.linkedin.com/posts/navin-premkumar-255746153_reality-check-straight-from-hande-kahraman-activity-7437403187453759488-0324), [Reddit](https://www.reddit.com/r/ProductMarketing/comments/176yi5n/)) |
| **Startup → big company** | Conditional, and happens less often than assumed | Domain depth plus specialist evidence: one family from Q1 done deeply. Tenure that reads as a choice, not churn. | Generalist breadth loses to specialists. Repeated short startup stints get questioned ("Each recruiter… asked me to explain"). | A (labour-market analogue: of Danish startup hires, about 84% stayed at or moved between small firms; hires into firms under 4 years old earned about 17% less over 10 years, but hires once the startup had about 50+ employees earned 2–4% more; [UCLA Anderson summary of Sorenson et al.](https://www.anderson-review.ucla.edu/start-up-pay/)) + C ([Reddit, Aug 2026](https://www.reddit.com/r/ProductMarketing/comments/1voe3kp/)) |
| **Sales-led → product-led** | Conditional | Core PMM skills transfer. The job expands into activation, onboarding and in-product education. Must define value in the first 30 minutes of use. | Running a sales-enablement playbook in a self-serve funnel. | C ([Reels, Sr Director PMM, Atlassian](https://sharebird.com/h/product-marketing/q/how-to-make-the-transition-from-sales-led-to-product-led-growth-company-in-a-pmm-role)); postings ask for PLG and activation experience ([LangChain](https://jobs.ashbyhq.com/langchain/7af64749-bc2c-4722-b40a-febac36fc56b)) |
| **Product-led / SMB → enterprise sales-led** | Conditional | Strategic thinking transfers. Deliberately learn buying committees, long cycles and multi-stakeholder content. Best done internally first. Being in demand at companies moving upmarket helps. | Underestimating multi-stakeholder dynamics. Applying cold to enterprise roles that ask for direct experience with buying committees. | B ([Sharebird, five senior PMMs](https://sharebird.com/h/product-marketing/q/how-can-someone-transition-from-smb-or-mm-product-marketing-to-enterprise-product-marketing-at-a-different-company)); demand: [Stripe](https://stripe.com/jobs/search?gh_jid=8090203), [Harvey CMO post](https://www.linkedin.com/posts/rachelhepworth_my-running-joke-for-marketers-is-that-you-activity-7419781065344540672-K173). No first-hand career story found. |
| **SE / SA / engineer → PMM (technical PMM especially)** | Works | Customer-facing technical experience. An internal move. Entering through technical or associate PMM roles. Gaps to close: positioning frameworks, launches, stakeholder management. | Pay cut (a good SE often earns more than a PMM). A pure engineer with no customer exposure struggles on soft skills. | B ([Sharebird](https://sharebird.com/h/product-marketing/q/how-common-it-is-to-pivot-to-a-pmm-role-from-a-more-technical-role-how-would-you-give-advice-for-those-who-want-to-do-it), [Reddit SE→PMM](https://www.reddit.com/r/ProductMarketing/comments/1fhkgyk/), [MongoDB posting](https://www.mongodb.com/careers/job/?gh_jid=8121863)) |
| **Sales / AE / BDR → PMM** | Conditional | Internal move. Target sales-facing PMM or enablement-heavy roles. Shift from one-to-one to one-to-many thinking. Path seen: BDR → CI → PMM. | Applying externally to product-facing (upstream) PMM roles. | B ([Reddit](https://www.reddit.com/r/ProductMarketing/comments/18mk658/), [Jennings, Toast → Sierra](https://www.linkedin.com/posts/grace-jennings-b00347136_six-years-ago-i-hung-up-the-phone-on-my-activity-7392668768948248576-IoZD), [Hemsworth](https://sharebird.com/h/product-marketing/q/what-do-you-look-for-in-an-application-for-a-pmm-role-from-someone-who-is-coming-from-an-adjacent-field-eg-sales-or-partnerships)) |
| **Content / demand gen / growth → PMM** | Conditional | Strong for messaging-, launch-communication- and first-PMM roles, where breadth is valued. | Less competitive for product-facing roles that are heavy on research, packaging and partnering with product. | B ([Reddit](https://www.reddit.com/r/ProductMarketing/comments/1i7gejc/), [Virden, demand gen → first PMM twice](https://www.linkedin.com/posts/alexvirden_hi-im-alex-and-today-is-my-birthday-activity-7509571251313717248-F28e)) |
| **CI / enablement → PMM** | Works (thin evidence) | CI work is already part of core PMM. Some postings name CI and enablement as acceptable backgrounds (Stripe Market Intelligence). | None documented. | C+ |
| **PM → PMM** | Works | Product depth is valued. Close the gaps in writing, enablement and channels. | PMs who only owned the backlog, with no customer or GTM exposure. | B ([PMA](https://www.productmarketingalliance.com/transitioning-from-product-management-to-product-marketing/), [DigitalOcean lead PMM, ex-product](https://www.linkedin.com/posts/arisigal_hiring-activity-7492968340953583617-3SYD)) |
| **PMM → PM** | Rarely, externally (2024–26) | An internal transfer. A technical background. A few employers (Ramp, Cursor) treat PM and PMM experience as interchangeable. | The PM market is crowded. Non-technical PMMs report "you'll drown" and return to PMM. | B ([Reddit](https://www.reddit.com/r/ProductMarketing/comments/1c7zh7x/), Sharebird) |
| **Technical marketing → core PMM** | Conditional (thin evidence) | Pursued for faster progression to director. | Not documented. | C ([Reddit](https://www.reddit.com/r/ProductMarketing/comments/1lp5it2/)) |
| **Agency / consulting → PMM** | Conditional | Agency: enter a domain where you're already credible (ads products, martech). Consulting: suits CI, pricing and strategy-heavy roles (see Q1). | A domain change and a function change at once. | C ([Correa, Notion](https://sharebird.com/h/product-marketing/q/what-advice-do-you-have-for-an-account-manager-at-an-ad-agency-who-wants-to-transition-to-product-marketing), [Batra, Zendesk](https://sharebird.com/h/product-marketing/q/id-love-to-make-the-jump-from-consulting-into-product-marketing-and-would-love-any-advice-you-have-for-making-that-transition-how-would-you-suggest-showing-that-my-skills-are-transferable-to-product-marketing)) |
| **IC → PMM leader** | Conditional | A first PMM who scales with the company (e.g. first PMM → CMO at Vanta). Player-coach roles. | Top ICs aren't automatically good managers. In sales data, the best performers were promoted but became worse managers. | A (adjacent field: [Benson, Li & Shue, NBER](https://www.nber.org/papers/w24343)) + C ([First Round on Vanta](https://x.com/firstround/status/2088294846792380447)) |

### Where sources disagree

- **Is a first-PMM seat a good career move?** The lemlist CMO lists "You'll be our first PMM hire" as an interview red flag ([post](https://www.linkedin.com/posts/domitilledesaintexupery_8-red-flags-when-interviewing-for-a-product-activity-7381215907043520512-hq07)). Others call it a career-maker (Vanta, Virden). Reconcile it by checking founder buy-in and resourcing before accepting.
- **Who should a startup's first hire be?** Spivak prefers startup-experienced people. Kramer prefers a level-down hire from a later-stage company. Both converge on someone trained at a larger company who still does hands-on work.
- **Which motion is more hireable?** A PMA opinion piece says product-led PMMs are favoured. Postings ask for enterprise experience more often (about 12 vs 6), and scale-ups ask for both.

### Claims rejected

| Claim seen | Why it was dropped |
| --- | --- |
| "Big-tech PMMs fail at startups" | No credible source says it outright. Evidence supports *conditional* success, not failure. |
| "Product-led PMMs are more hireable" | Single opinion piece with no data. Contradicted by posting counts. |
| "PMM → PM is the natural next step" | Dated (pre-2023) framing. 2024–26 first-hand reports show the external path stalling. |
| Aakash Gupta's PMM→PM statistics | No sources given. The page promotes the author's own courses. |
| "56% of PMMs didn't plan to be PMMs" used as transition evidence | From 2020, and says nothing about which moves succeed. |

### Agent rules

1. **Count the variables changing** in each target role (function, stage, motion, domain, employer). Flag a move changing three or more as high-risk, and suggest a stepping-stone role that changes one or two.
2. **Prioritise domain and audience match over stage match** when ranking roles. That is what postings ask for most often.
3. **For career switchers into PMM**, put internal transfer first. Externally, target postings that name adjacent backgrounds, plus technical or associate PMM, sales-facing PMM or first-PMM roles that fit their background.
4. **Big-company candidate → startup:** make sure their materials show hands-on, IC-level output and generalist range. Prepare them to check founder buy-in, budget and scope before accepting a first-PMM role.
5. **Startup candidate → big company:** reframe broad experience as depth in one Q1 job family, and pre-empt the tenure question with a clear narrative.
6. **Product-led ↔ enterprise:** for companies moving upmarket or hybrid, sell motion-bridging experience. For pure enterprise roles, show evidence of buying-committee work.
7. **Don't recommend PMM → PM as an external move** without a technical background or an internal path. Warn SE→PMM switchers about the likely pay cut.

## Q3. What must a PMM manager, a senior PMM and a director each be able to show to get hired?

**Short answer.**

- **PMM** (mid-level IC titled "Product Marketing Manager"): show that you *executed* launches and enablement for a defined product area, and that one metric moved.
- **Senior PMM:** show that you *scoped and owned* the strategy for a segment or portfolio without hand-holding, influenced peers without authority, and can present samples of the work with results.
- **Director:** show that you *built and coached a team*, owned company- or platform-level narrative, partnered with the C-suite, and can attribute pipeline, win-rate or revenue impact "with specifics".

Years of experience overlap heavily between PMM and Senior. Scope and evidence of ownership are what separate the levels.

### Evidence base and caveats

- **Postings:** 218 deduplicated PMM-titled postings (Greenhouse, Lever and Ashby, pulled Jul–Oct 2026), bucketed by title: PMM n=74, Senior n=53, Staff/Principal/Lead n=55, Director/Head/VP n=30. Counts are keyword-based. People management and hiring loops were hand-coded. **A** for those employers.
- **Career ladders:** [GitLab's public PMM ladders](https://handbook.gitlab.com/job-families/marketing/product-marketing-manager/) (A) and the [PMA career table](https://www.productmarketingalliance.com/content/files/2025/08/Product-marketing-career-table.pdf) (B; PMA sells certifications).
- **Practitioners:** about 15 named PMM leaders on Sharebird, about 14 credible hirer posts on LinkedIn and X, and about 6 first-hand Reddit interview accounts.
- **Skew:**
  - Large, AI-heavy companies dominate. 81–90% of postings in every bucket mention AI.
  - Big enterprises hiring through Workday (Salesforce, Adobe, Microsoft) are absent.
  - **Titles are not comparable across companies.** Stripe's plain "PMM" asks for 7+ years, while Rillet's "Senior PMM" asks for 10+.
  - Director n=30 is small.

### Level by level

| What to show | PMM | Senior PMM | Director / Head |
| --- | --- | --- | --- |
| **Years (posting median, range)** | 5 total (2–10); GitLab P3: 3–4 in PMM | 6 total (2–15), about 5.5 in PMM; GitLab P4: 6 total, 4+ in PMM | 10 total (5–15), about 10 in PMM, plus a median of 3–4 yrs managing people; GitLab: 10+ incl. 3+ managing senior PMMs |
| **How much direction they need** | "Given a clear problem and solution → owns execution" | "Given a clear problem → owns the solution and execution". Scopes the work; minimal supervision. | Sets the PMM strategy and roadmap; balances vision with team execution |
| **Scope** | One product area or feature set | Segment, ICP or portfolio. ICP or segment work jumps from 41% to 79% of postings, and multi-product scope from 32% to 58%. | Owns a product line or the platform (60%); company narrative or category (20%); a VP owns pricing and packaging |
| **Influence** | Works with PM and sales | Leads cross-functional peers "without relying on formal authority" ([Ramp](https://jobs.ashbyhq.com/ramp/cdc3cb5a-8c6d-4820-86cf-5f9daa2b41fc)); mentors (30% of postings) | Exec audience (53%) and named CPO/CRO/CMO partnership (46%); shapes the product roadmap |
| **People management** | None (2%) | Rare (16%); IC at GitLab and in most postings | Required in 87% (hand-coded), usually player-coach with 3–5 reports. Managing managers in only 3 of 30 (Datadog, Plaid, Airwallex). 4 of 30 Director roles are effectively IC. |
| **Outcomes to prove** | Adoption (74%), some pipeline (37%); "measurable outcomes" you can point to | Adoption after launch "using data"; revenue (52%); "clear results you can speak to" | Pipeline, deal velocity or win rate "demonstrably influenced" ([Braze](https://job-boards.greenhouse.io/braze/jobs/8089829)); metric-tied track record in 47%, the highest of any level |
| **Work to bring** | A shipped messaging doc, launch plan and enablement kit; can explain the frameworks and how messaging was validated | A portfolio of samples you personally wrote, with results. [Deepgram](https://jobs.ashbyhq.com/deepgram/0f597b67-3cd4-4d56-b951-d555031ee5cc): "We will ask to see it." [New Relic](https://job-boards.greenhouse.io/newrelic/jobs/5429208008) asks the same. | Functions owned, with programs and metrics; a team-building story; positioning pushed "through real internal resistance" ([Veriff](https://www.veriff.com/careers/position/8626079002)) |
| **Grade** | A + B | A + B (4+ named leaders on autonomy) | A + C (hirer posts thin on director-specific detail) |

Sources for the autonomy wording: [Geller, ex-LinkedIn](https://sharebird.com/h/product-marketing/q/can-you-differentiate-between-a-product-marketing-manager-and-senior-pmm), [Silverkorn](https://sharebird.com/h/product-marketing/q/how-do-you-know-youre-ready-to-move-from-pmm-to-senior-pmm), [Chung, Credit Karma](https://sharebird.com/h/product-marketing/q/what-are-some-key-attributes-that-an-experienced-pmm-has-or-needs-to-get-to-spmm), [Gazarek and Gee](https://sharebird.com/h/product-marketing/q/what-are-the-fundamental-differences-between-a-pmm-and-a-senior-pmm-what-are-some-clear-indicators-that-someone-is-ready-to-take-on-a-senior-pmm-role-and-the-responsibilities-that-come-with-it). Director quotes: [Zocdoc](https://job-boards.greenhouse.io/zocdoc/jobs/8211359) ("shaping company-level narrative… not just individual product launches"), [Datadog Sr Director](https://careers.datadoghq.com/detail/8196718/?gh_jid=8196718) ("second-line leader"), [ActiveCampaign](https://jobs.lever.co/activecampaign/fa5bd04f-1af1-4b06-87d9-004d82435545) ("with specifics").

**The IC track above Senior** (Staff, Principal, Lead): about 8 years. The distinctive asks are pricing and packaging (40%) and category or narrative work (20%). Management is rarely required (14%). GitLab Principal adds external thought leadership (speaking, publishing). **A**

### Signals that are the same at every level

- **Launch and enablement experience is the baseline**, in 84–90% of postings at all levels. Showing it doesn't set you apart. Showing a result from it does. **A**
- **Concise, specific stories beat generalities.** About 10 named leaders list red flags: hypotheticals, generic answers, JD bullets pasted onto a resume, rambling, and discomfort presenting ([Sharebird red-flags thread](https://sharebird.com/h/product-marketing/q/what-are-some-of-the-most-common-red-flags-youve-come-across-either-on-a-candidates-resume-or-initial-interview-that-youd-advise-future-product-marketing-managers-to-avoid), answers 3–8 yrs old). **B**
- **Position yourself.** "How are you unique?" is used as a direct test of differentiation skill ([Andrews, then Sr Director PMM, Pendo](https://x.com/Marcus_Andrews/status/1460960284890255368)). Candidates should also state which PMM type they are: sales, product or strategy ([Sauvage](https://www.linkedin.com/posts/julien-sauvage_ive-worked-with-a-lot-of-product-marketers-activity-7511066138043265024-Nn3P)). **C+**
- **Be able to say how PMM impact is measured.** "Most senior PMM candidates skip" this question ([Crane, Sharebird talent lead](https://www.linkedin.com/posts/cranelaurena_hot-off-the-press-our-latest-deep-dive-activity-7458188758555938817-FpFH)). **C**

### The interview loop

- **Shape:** recruiter → hiring manager → 1–2 cross-functional peers → 1–2 executives → a presentation or case. Senior loops of 6–10 conversations are reported more than once. GitLab's director loop: recruiter, hiring manager, 2–4 team members, then leadership. **B** ([Reddit](https://www.reddit.com/r/ProductMarketing/comments/1laojx8/), [GitLab](https://handbook.gitlab.com/job-families/marketing/product-marketing-management/))
- **The presentation is the most common gate.** Formats: a GTM or launch plan from scratch, a launch you already ran, a messaging refresh, or a 45-minute panel case. About 9 employers disclose one in the posting (e.g. Veeva at every level, Attio's "track record interview", Nylas). **A/B**
- **What passes:**
  - Reframe the problem and state your assumptions.
  - Go deep on one segment, not shallow on three.
  - Draw one thread from insight to positioning to launch to metrics.
  - Show the trade-offs.
  - Justify choices with what you heard in earlier interviews.
  - Match KPIs to the panel: user metrics for product, revenue for sales.
  - Presenting a framework rather than answers, or your own past launch, has worked well.
  - **B** ([Chyzhova, 20+ PMM interviews](https://www.linkedin.com/posts/julianachyzhova_productmarketing-activity-7414912148667199488-bJ8_), [Reddit](https://www.reddit.com/r/ProductMarketing/comments/1f1zr8u/), [Pei](https://www.linkedin.com/posts/yilinpei_pmm-interview-assignments-are-getting-out-activity-7508946730462203904-DRGr), who sells coaching)
- **What fails:**
  - Typos and low effort.
  - Undisclosed AI use, or no original idea. "Execution is cheap. Thinking is not."
  - Over-building: 30–40 slide decks don't reliably help.
  - One sceptic outside marketing on the panel, often a CEO or head of product, sinks the candidate.
  - **B**
- **Director-specific:** a 30-60-90 day plan is a common artifact. Leaders advise learning in days 0–30 and understanding historical revenue and user growth deeply ([Lauer AMA](https://sharebird.com/h/product-marketing/ama/instruqt-vp-of-marketing-sean-lauer-on-product-marketing-306090-day-plan)). **C**

### Where sources disagree

- **Take-homes.** Some hiring managers defend them. Several 5–10+ year PMMs refuse them or cap their effort, and at least two leaders argue presentation rounds test "the one skill the job least depends on". The compromise practitioners accept is presenting past work, or a time-capped framework.
- **Portfolios.** Postings at Senior level demand them, and leaders treat them as key evidence. Some Reddit hiring managers distrust them because the work is rarely done by one person alone. Narrating your own decisions and results answers both views.
- **Is a Senior PMM a manager?** The PMA table says it "assumes a managerial role". GitLab and most postings treat Senior as an IC level, with management starting at Senior Manager or Director.

### Claims rejected

| Claim seen | Why it was dropped |
| --- | --- |
| Years of experience define the level | Posting ranges overlap (PMM 2–10, Senior 2–15). Scope and ownership are the differentiators. |
| A Senior PMM manages people | Only 16% of Senior postings require it. GitLab and the practitioners treat Senior as an IC level. |
| Directors manage managers | Only 3 of 30 Director-level postings require it. Most directors are player-coaches. |
| SEO interview-question lists (testlify, hirequotient and similar) | Generic, with no hirer evidence. |
| Down-levelling is common for big-company directors joining startups | Only one data point was found. Treated as an open gap. |

### Agent rules

1. **Level from requirements, not title.** Map each posting to PMM, Senior, Staff or Director using scope, autonomy, influence and management language, not the title or years alone.
2. **Run an evidence gap check for the target level.** For each candidate, check that the materials contain:
   - PMM: a launch, an enablement asset and one metric.
   - Senior: segment or portfolio ownership, influence without authority, mentoring, and a samples portfolio with results.
   - Director: a team built or coached, a company-level narrative, CxO partnership, and pipeline, win-rate or revenue impact with numbers.
3. **Rewrite resume bullets as "scope → action → metric".** Flag any bullet that reads like a JD duty, or has no number, for Senior and above.
4. **Prepare a portfolio for Senior and above:** 3–5 artifacts, each with context, the candidate's own role, the decision made and the result. Don't share confidential material; narrate frameworks instead.
5. **Presentation prep:** reframe the problem, state assumptions, go deep on one segment, show the trade-offs, and tie KPIs to the panel. Cap effort and disclose any AI use. Prepare a 30-60-90 plan for Director roles.
6. **Flag title mismatch both ways.** A small-company "Senior" or "Director" may map to a large-company PMM or Senior. A large-company PMM may already meet a startup's Senior bar.

## Q4. Which public signs show a B2B SaaS company needs PMM help before a job is posted, and which mislead?

**Short answer.** No published dataset links any public signal to a later PMM hire. The best evidence is our own backtest (30 companies that posted PMM roles vs 16 similar companies that didn't) plus hirer statements. Ranked by strength:

1. **A company-wide hiring burst in the last 90 days** is the only statistically significant signal.
2. **A new marketing leader**, directional.
3. **An acquisition**, directional. PMM roles are often named after the acquired product.
4. **A stated move upmarket or a first-of-its-kind launch.** Hirers name this most often.

**Funding and product launches look promising but mislead on their own.** Similar companies that didn't post had them almost as often.

### The evidence base

- **Backtest (A for this sample, small n, observational).** 30 companies with a PMM posting first published Mar–Sep 2026, Series A to public, compared with 16 comparable B2B SaaS companies with no PMM posting. Each was researched for dated public events in the 12 months before the posting. Data and sources are in the session scratchpad (`q4_backtest.csv`).
  - Limits: small samples, partial coverage of exec hires and rebrands for about 18 companies, and hiring counts that include only roles still open.
  - Prior PMM departures and homepage rewrites couldn't be measured.
- **Hirer statements** on LinkedIn and Sharebird: 5 hirers on launches, 3–4 on upmarket moves. **B**
- **Funding-lag, posting-life and ghost-job data** from vendors and platforms, graded below.

### Signal ranking

| Rank | Signal | Posting companies vs non-posting (prior 12 months) | When it matters | How to read it | Grade |
| --- | --- | --- | --- | --- | --- |
| 1 | **Hiring burst:** 3+ new go-to-market roles posted in the last 90 days | 75% vs 27% among companies with 10–100 open roles (lift 2.7×, p=0.02) | 0–3 months | Read it as "scaling fast", not "adding sales". The sales share of new roles was the same in both groups (34% vs 37%). | A (sample) |
| 2 | **New CMO, VP Marketing or CPO** | 13% vs 0% (4 vs 0 companies; not significant) | From about 2 weeks up to 11 months after the start; median about 6 months | New leaders build teams. Vanta named a CMO on Aug 13, 2026 and posted a PMM Lead role on Aug 28 ([announcement](https://techintelpro.com/news/ai/enterprise-ai/vanta-names-sarah-scharf-as-chief-marketing-officer-as-trust-becomes-defining-ai-challenge)). | C+ (directional) |
| 3 | **Acquisition** (the company bought another) | 20% vs 6% (lift about 3×; not significant) | 3–9 months after the deal | PMM roles are often titled after the acquired product. ClickHouse bought Langfuse (Jan 2026) and posted "Langfuse – Product Marketing Manager" roles in Sep 2026 ([deal](https://clickhouse.com/blog/clickhouse-acquires-langfuse-open-source-llm-observability)). 1Password posted a PMM role for its Apono acquisition. | C+ (directional) |
| 4 | **Stated move upmarket or into new segments, or a first-ever launch or pricing product** | Backtest inconclusive (13% vs 19%, small counts) | Live while the hiring post or announcement is recent (weeks) | This is the reason hirers give most often when opening a *first* PMM or Director role. Examples (LinkedIn hiring posts, Jul–Sep 2026): Fleetio's VP PMM "moving upmarket", TruckerCloud's first Director of PMM tied to a pricing launch. | B (hirer-stated) |
| 5 | **Major product launch** | 93% vs 75% (lift 1.2) | Strongest 3–6 months before a posting (60% vs 31%) | Nearly every company launches, so it is background context, not a trigger. | A (sample): weak |
| 6 | **Funding round** | 40% vs 31% (lift 1.3); median 253 days before the posting | 3–9 months after the round | Visible hiring starts a median 35 days after an announcement (Series A: 54 days). Only 23% of 474 funded startups showed any visible staffing signal at all ([Signalbase](https://www.trysignalbase.com/article/is-the-fundraising-signal-still-useful-in-2026), vendor). Supabase raised $100M and then $500M with no PMM posting. | A (sample) + B− (vendor): weak alone |
| 7 | **Visible messaging drift:** the website doesn't reflect recent launches; the sales story differs by channel | Not measurable from outside at scale | Current | Practitioners describe the underlying need ("sales tells a different story on every call"), but they mostly sell fractional services and the symptoms are internal. | C |
| — | **A PMM leaving** (backfill) | Could not be measured | — | Plausible: 80% of PMMs are on teams of 1–5 ([PMA 2024](https://www.productmarketingalliance.com/state-of-product-marketing-2024/)), so one departure leaves a gap. Check LinkedIn for recent departures. | C |

**Signals stack.** Funding, an exec hire or an acquisition appeared in 57% of posting companies vs 38% of the others. The most common combination among posting companies was a launch plus a hiring burst (19 of 30). **A** (sample)

### How recent signals must be

- **Before a posting exists:**
  - Hiring bursts matter for 0–3 months.
  - A new marketing leader matters most in their first 6 months.
  - Acquisitions, 3–9 months.
  - Funding, 3–9 months. Outreach on announcement day is earlier than any visible hiring.
  - Older than 12 months: drop it.
- **Once a role appears on the company's own job board, the window is days.** Median posting life is 8 days on Lever and 14 on Greenhouse and Ashby, and 54% of postings close within 30 days ([JobsPipe, Sep 2026](https://jobspipe.dev/job-posting-lifespan); sample size not stated). **B−**
  - LinkedIn and Indeed listings show about 30 days because of their auto-expiry, so a role that looks open there may already be closed.
- **Published vendor rules such as "act within 24–48 hours" or a "30-day decay" have no data behind them.** Vendors disagree, and one ([Unify](https://webflow.unifygtm.com/explore/signal-decay-half-life-of-buying-signals)) explicitly refuses to give numbers. **C**

### Signals that look promising but mislead

- **A funding announcement on its own.** Similar companies had it almost as often, and most visible hiring lags weeks to months.
- **A product launch on its own.** Almost every company launches something.
- **"We're hiring our first marketer" or "we need a PMM".** Several practitioners show the real need is often demand gen, marketing ops or content. One Reddit thread's top comment (60 upvotes) read a CEO's "PMM" list as a marketing-ops job. Founders also report filtering *out* candidates who define themselves narrowly as "PMM". **B**
- **Too early.** With no repeatable sales motion or stable ICP, the need becomes fractional or project work, not a full-time role (Sharebird answers from Twilio and other practitioners, plus a 2026 LinkedIn post). **B**
- **Open postings themselves.** About 18–22% of postings per quarter are never filled, according to Greenhouse's own data (via [Korn Ferry](https://www.kornferry.com/insights/this-week-in-leadership/ghost-job-posts-a-mounting-frustration)). **B**
- **Total headcount growth.** Startup hires have roughly equalled departures since 2023, and new hires skew to engineering (29.7%) and sales (16.6%) ([Carta H1 2025](https://carta.com/data/startup-compensation-h1-2025-full-report/)). Growth is mostly backfill. **A**

### How to act on a signal

- **Warm paths win.** About half of US job seekers say a referral was used in their hiring ([Philadelphia Fed](https://www.philadelphiafed.org/the-economy/macroeconomics/how-do-job-referrals-impact-the-us-labor-market)). **A** Unposted roles that do circulate (e.g. a CMO's network post for a launch-tied fractional PMM) drew 100+ applicants within days, so being early matters. **C**
- **Show pre-work.** Hirers report choosing candidates who arrived having used the product and with specific ideas: a founder hired a head of marketing who had "5 ideas" and had built a resource from the product's docs. **C**
- **Diagnose the need before pitching.** "Sales isn't working" can mean many things. Tie the outreach to the specific signal: the acquired product, the new segment, the new leader's mandate. **C**

### Claims rejected

| Claim seen | Why it was dropped |
| --- | --- |
| "70–80% of jobs are never posted" | No primary source. It comes from 1970s–80s career-advice books and circular citation, and it blurs "found through networking" with "never posted" ([JobMob trace](https://jobmob.co.il/blog/hidden-job-market-myth/)). |
| "New execs spend 70% of their budget in the first 100 days" | No traceable source. It circulates on signal-vendor sites. |
| Funding raises job postings 87% in 90 days (Employbl) | The page couldn't be opened to verify. Search snippets suggest that most of the effect disappears against a control group. |
| "94% of fractionals win clients through referrals" | A second-hand citation of a report we didn't open. |
| Exact decay windows from intent-data vendors | Opinion without data, and the vendors contradict each other. |
| Resume Builder's "40% of managers post fake jobs" | An opt-in online survey with weak sampling. |

### Agent rules

1. **Score each target company's need for PMM** from dated public events (the weights are our inference, calibrated on the backtest):
   - Hiring burst of 3+ go-to-market roles in the last 90 days: **+3**
   - New CMO, VP Marketing or CPO in the last 6 months: **+3**
   - Acquisition 3–9 months ago: **+2**, and match the candidate to the acquired product
   - A stated upmarket, new-segment or first-pricing move: **+2**
   - Launch in the last 3–6 months: **+1**
   - Funding 3–9 months ago: **+1**
   - Layoffs or a hiring freeze in the last 6 months: **−3**
   - Any event older than 12 months: **0**
2. **Treat funding or a launch alone as "watch", not "act".** Act at a score of 4 or more, or when two firmographic triggers stack (funding, exec hire, acquisition).
3. **Check the role fit before outreach.** If the company is pre-repeatable-sales, or the visible need is content or demand gen, label the opportunity "generalist or fractional", not "PMM".
4. **Watch the company's own job board (Greenhouse, Lever, Ashby) daily for scored companies.** When a PMM role appears, apply and get a referral within 7 days.
5. **Route outreach through warm paths first:** the new marketing leader, a mutual connection, or the acquired company's team. Attach a short outside-in diagnosis tied to the trigger event.
6. **Never cite the hidden-job-market or 100-day-budget statistics** in candidate messaging.

## Q5. With 60 minutes and only public information, how do you read a company's GTM?

**Short answer.** Read in three layers:

1. **What the company says about itself:** pricing page, then homepage.
2. **Where it is actually investing:** job postings, filings, Wayback history.
3. **What buyers say:** low- and mid-star reviews, communities.

Start with the pricing page, because it sets your hypothesis about the sales motion. Spend the most time on job postings. They are the most underrated source, and for public companies the 10-K/10-Q is the gold standard. Treat homepage customer counts and logos, review-star averages, traffic estimates and startup "ARR" claims as marketing or as directional at best, never as fact.

### Evidence base

- **Field test (A for these cases).** On 6 Oct 2026 we ran a timed, outside-in read of three companies, logging 35 source × company results with every fact cross-checked: [Attio](https://attio.com) (Series B, product-led plus sales), [Vanta](https://www.vanta.com) (late-stage, sales-led) and [Datadog](https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=0001561550) (public). Minutes are estimates, not timed.
- **Practitioner workflows (B).** About 15 credible practitioners describe their order, with strong convergence. Examples: Palo Alto Networks' CI and enablement leader, Demandbase's Director of PMM, Datadog's VP PMM, and Reddit CI and PMM threads.
- **Source-reliability research (A/B).** Academic and platform studies on reviews, traffic estimators and Glassdoor, the FTC review rule, and reporting on inflated ARR.
- **Positioning method:** [Dunford's](https://www.aprildunford.com/post/a-quickstart-guide-to-positioning) five components and [Pierri's](https://www.peakspancapital.com/master-classes/the-ultimate-guide-to-homepage-positioning) homepage checks give the lens for reading a site.

### The 60-minute sequence

| Minutes | Open | What to look for | Watch out for |
| --- | --- | --- | --- |
| 0–5 | **Pricing page** | The motion: free tier or trial vs "contact sales". What plans are built around (seats, usage, credits). Which features are held back for enterprise (SSO, SCIM, audit). Ignore the prices themselves. | Hidden prices mean sales-led. G2 and other third-party pages often show stale pricing. In the field test, G2 listed Attio's old $29/$69 tiers. |
| 5–20 | **Careers page, via the job-board API** (Greenhouse, Ashby or Lever JSON) **plus 2–3 GTM job descriptions** | Count roles by function: AE vs SDR vs SE vs CSM vs partner. Look for segment names (SMB, mid-market, strategic, public sector), geographies, quota and deal-cycle wording, and the ICP described in the job descriptions. | One role can be one director's idea. Read patterns across several postings, not single ads. |
| 20–30 | **Filings, for public companies** (10-K/10-Q on EDGAR) | Search for: customers, "$100,000", net retention, "Sales and marketing", "compete", "largest customer", risk factors. Also the sales-org description in the business section. | The risk boilerplate is often copied between filings. The MD&A and quarter-specific risks are where the news is. |
| 30–38 | **Homepage, then Wayback snapshots from 12 and 6 months ago** | The headline promise and who it's for. What it claims to replace. Category vs use-case framing. How the headline, plans and value metric have drifted over time. | Logos skew to famous brands. Customer counts conflict across pages. Wayback misses numbers drawn by JavaScript. |
| 38–42 | **Customers / case-study page** | How many stories there are and what size and industry the companies are. That reveals the *real* ICP. | Selection bias: churned logos stay up. |
| 42–45 | **Funding and launch press, plus the changelog** | Last round, stated use of funds, launch cadence. | ARR figures in "exclusives" come from the company and aren't audited. |
| 45–52 | **Reviews** (G2, Capterra, TrustRadius) | The tag counts for pros and cons, and the text of 1–3 star reviews: complaints, switching reasons, discounting, named competitors. | Ignore the average and the review volume. |
| 52–57 | **Communities** (Reddit, Hacker News via the Algolia API, Slack groups) | Searches like "\[company\] alternative", "\[company\] pricing" or "\[company\] bill" for unprompted complaints and comparisons. | Brand-name clashes ("vanta" returns Vantablack). Developer skew on Hacker News. |
| 57–60 | **Search "\[company\] vs"; Similarweb only for paid keywords** | Who buyers actually compare it with. | Don't use traffic totals (see below). |

### What 60 minutes actually surfaced

All of these were found in the field test, and none were visible on the homepages:

- **Vanta:** the job postings showed things published nowhere else:
  - a 30-day inbound cycle for early-stage AEs
  - "Strategic" AEs running five or more six-figure deals
  - a new public-sector (SLED) team and a government partnerships director
  - expansion into Japan and German-speaking markets
- **Attio:** the homepage says 30,000+ customers and shows OpenAI and Shopify logos. But all 7 case studies are venture-backed startups, the AE bar is 2+ years and the SE is labelled "Mid-Market". Wayback shows the headline moving from "next gen of CRM" to "agentic revenue", and the value metric moving from seats to credits.
- **Datadog:** the homepage says "thousands of customers". The 10-Q (filed 6 Aug 2026) gives about 33,400 customers, 4,720 at $100k+ ARR (91% of ARR), net retention in the low 120%s, sales and marketing at 28% of revenue, and a "reduction in usage from our largest customer".

### Source reliability

| Source | Verdict | Evidence | Grade |
| --- | --- | --- | --- |
| **Job postings / careers page** | **Underrated: highest signal per minute** | Field test: it answered ICP, motion, segments, sales structure and geography for all three companies. 6+ practitioners call it the most honest page on the site. Caveat: online postings under-represent small firms ([NBER, 2026](https://econpapers.repec.org/RePEc:nbr:nberwo:35697)). | A + B |
| **10-K / 10-Q / S-1** | **Gold standard** (public companies only) | Audited and legally liable. In the field test it exposed a customer risk the homepage hid. | A |
| **Wayback Machine** (pricing and homepage history) | **Underrated** | 42% of 3,000+ tracked SaaS pricing pages changed prices in Q1–Q3 2024 ([Growth Unhinged / PricingSaaS](https://www.growthunhinged.com/p/state-of-saas-pricing-changes-2024); vendor-linked), so one snapshot misleads. Practitioners also read removed public pricing as a sign of a move upmarket. | A (test) + B |
| **Review text: 1–3 stars and tag counts** | **Underrated** | Complaints and switching reasons are consistent with community threads. Practitioners favour 3-star reviews as the most honest. | B |
| **Pricing page (current)** | Reliable for structure | It sets the motion hypothesis. Check it against Wayback history. | A (test) |
| **Customers / case studies** | Reliable for the real ICP, misleading for reach | 7–11 stories vs claims of 16,000–30,000+ customers. | A (test) |
| **LinkedIn employee data** | Directional only | Useful for the function mix and growth trend. Counts include stale profiles and contractors, and no independent accuracy study exists. | C |
| **Review star averages and volume** | **Overrated** | 91% of 6,372 tools rate 4.0 or above ([Toolradar, 2026](https://toolradar.com/reports/software-review-ratings-2026)). Incentivized reviews run about 0.5 stars higher ([Management Science, 2023](https://news.ufl.edu/2023/08/incentivized-online-reviews-deceive-consumers/); B2C). 76% of TrustRadius reviews are incentivized ([TrustRadius, 2022](https://go.trustradius.com/rs/827-FOI-687/images/TrustRadius-Measuring-Integrity-Review-Quality-Report.pdf)). Review volume tracks campaigns: one company went from 7 to 107 reviews in a quarter using $20 gifts ([Reachdesk](https://www.reachdesk.com/blog/how-reachdesk-went-from-7-g2-reviews-to-107-in-one-quarter)). The [FTC rule (Oct 2024)](https://www.ftc.gov/news-events/news/press-releases/2024/08/federal-trade-commission-announces-final-rule-banning-fake-reviews-testimonials) still allows targeting happy users with gifts not tied to the review's sentiment. | A/B |
| **Homepage customer counts and logos** | **Misleading** | Attio: 30,000+ (homepage) vs 5,000 (Aug 2025 press) vs "thousands" (customers page). | A (test) |
| **Startup "ARR" in press** | **Misleading** | Contracted ARR is reported as ARR, sometimes about 70% above actual, and it is unaudited ([TechCrunch via Yahoo, May 2026](https://finance.yahoo.com/sectors/technology/articles/vcs-founders-inflated-arr-crown-204048491.html)). | B |
| **Traffic estimators** (Similarweb, Semrush, Ahrefs) | **Overrated** for absolute numbers | For small sites, nearly all estimates were off by 40% or more ([Screaming Frog](https://www.screamingfrog.co.uk/how-accurate-are-website-traffic-estimators/), old). On 787 sites the estimates scattered widely around actual traffic ([OWOX](https://customerthink.com/similarweb-vs-semrush-which-offers-more-accurate-data/)). In the field test, app logins inflated "direct" traffic. Use only for paid keywords and lookalike sites. | B |
| **Glassdoor** | Misleading as a level | Voluntary reviews are polarised and average about 0.6 stars below forced ones ([IZA DP 11367](https://repec.iza.org/dp11367.pdf)). It is about culture, not GTM. | A− |
| **Gartner Magic Quadrant** | Overrated as an objective ranking | "Ability to execute" rewards scale. Pay-to-play was not proven in court ([NetScout v. Gartner](https://www.theregister.com/2020/01/16/netscout_gartner_lawsuit/)). | A (legal) / C |
| **Crunchbase** | Fine for large announced rounds only | Incomplete for small and early rounds. Paywalled, and press usually covers the same facts. | C |
| **Ad libraries** (LinkedIn, Meta, Google) and BuiltWith | Unproven | Blocked to direct requests in this test. \*\*Update from Q10:\*\* LinkedIn, Google and Meta ad libraries are reachable through Apify actors, and show offers, messages and landing pages, but only impression bands and no spend; keyword searches pick up similarly named brands. BuiltWith detection lags adoption. | C |

### Where sources disagree

- **How deep to go:** sales reps cite "5 minutes max". Some revenue leaders spend 45 minutes on the 10-K for enterprise accounts. For a PMM interview or competitive teardown, the full 60 minutes is justified.
- **Which stars to read:** 1-star reviews give the switching pitch, while 3-star reviews are the honest balance. Read both.
- **Are public sources enough?** CI and win/loss practitioners say public data "only takes you so far". Interviews with lost prospects and customers beat any public source, so flag findings as hypotheses to test.

### Claims rejected

| Claim seen | Why it was dropped |
| --- | --- |
| "G2 organic reviews average 9.16/10 vs TrustRadius 7.85" | Only in a search snippet. The original page couldn't be traced. |
| "Wappalyzer is 64% accurate" and similar tool-accuracy figures | Competing vendors' claims, with no method given. |
| SparkToro's traffic-tool correlations (e.g. Semrush 0.79) | The original page returned 403. The figures come from snippets, and the author has ties to the tool vendors. Directionally consistent with the other studies, so the conclusion stands without these numbers. |
| "72% of CMOs start vendor searches in private communities" | A second-hand citation from a vendor (Wynter). Not opened. |
| Gartner is pay-to-play | Not proven in court, and the main critic was a vendor left out of the quadrant. |

### Agent rules

1. **Run the sequence in order** and stop at 60 minutes: pricing → job board API and 2–3 GTM job descriptions → filings (public companies only) → homepage plus Wayback at 12 and 6 months back → case studies → press and changelog → low-star reviews → communities → "\[company\] vs".
2. **Pull jobs from the company's own job board API** (Ashby, Greenhouse or Lever JSON), not LinkedIn. Tally roles by function, segment and geography, and quote ICP or deal-cycle wording from the job descriptions.
3. **Cross-check every number with at least two sources.** Where they conflict, prefer filings, then job descriptions and case studies, then press, then the homepage. Report the conflict rather than picking one silently.
4. **Never present as fact:** review star averages, review counts, traffic totals, LinkedIn headcount levels, homepage customer counts, or unaudited ARR. Use them as direction or trend only, and label them so.
5. **Output a one-page GTM read covering:** ICP and segments, motion, pricing and value metric, positioning (now vs 12 months ago), competitors, sales org and hiring, momentum, top customer complaints, and 3 open hypotheses to test in interviews.
6. **Use the read in candidate materials.** Tie each insight to a PMM gap the candidate can fill. For example: "public-sector team forming, with no public-sector case studies yet".

## Q6. Which PMM problems can you spot reliably from outside, and which usually turn out wrong once you're inside?

**Short answer.** From outside you can reliably see **symptoms in published artifacts**:

- a generic or unclear value proposition
- too many audiences in one message
- inconsistency between the website, job descriptions and what sales says
- a mismatch between claims and proof
- confusing pricing
- positioning that keeps changing
- absence from the places buyers build shortlists

You usually **can't see the cause**. The most common outside misreadings:

- **"Bad copy":** usually an unmade positioning or ICP decision, or executives who disagree.
- **"They lose on price" or "to competitors":** reps misattribute losses, and 40–60% of deals end with no decision.
- **"Low inbound means bad demand gen":** the company isn't on shortlists that are set before buyers make contact.

Treat every outside diagnosis as a hypothesis about the symptom, not a verdict on the cause.

### Evidence base

- **Buyer and win/loss data:**
  - [Gartner, Jun 2025](https://gcom.pdo.aws.gartner.com/en/newsroom/press-releases/2025-06-25-gartner-sales-survey-finds-61-percent-of-b2b-buyers-prefer-a-rep-free-buying-experience): 632 B2B buyers, Aug–Sep 2024.
  - [6sense Buyer Experience 2025](https://6sense.com/report/buyer-experience/): about 4,000 buyer responses plus 766 in a second survey.
  - Win/loss vendors: Corporate Visions, Klue, Clozd. All sell win/loss work, so they have a conflict of interest.
  - The JOLT research: 2.5M sales calls, pre-2023.
- **Expert outside-in diagnosis:** Dunford, Pierri/Fletch and Kramer/MKT1. Fletch and MKT1 sell this work.
- **Inside accounts:** Clay's founders (First Round), Sharebird leaders (Zendesk, Instruqt, HeyGen, ServiceNow), and about 10 credible practitioners on Reddit, LinkedIn and Hacker News.
- **Q5 field test findings** (Attio, Vanta, Datadog).
- **Gaps:**
  - No study compares outside-in assessments with internal truth directly.
  - We found no real-buyer study of how often homepages are unclear.
  - We found no first-hand account of how a candidate's critique of a company's messaging landed in an interview.

### Problems you can spot reliably from outside

"How sure" has two parts: whether the symptom is real, and whether the cause you'd guess is right.

| Problem | What you see | Where | How sure | Grade |
| --- | --- | --- | --- | --- |
| **Generic, interchangeable value proposition** | The hero promises the category's generic outcome ("increase revenue", "save time"). Swap in a competitor's logo and nothing changes. | Homepage hero next to 2–3 competitors' heroes | Symptom: **high**. Cause: low | B ([MKT1/Pierri teardown](https://newsletter.mkt1.co/p/positioning-and-messaging-teardown); 4 independent practitioners) |
| **Comprehension failure** | After reading the hero you can't say what it is, who it's for, or what it replaces. | Homepage, "Product" page | Symptom: **high**. Cause: low | B ([PeakSpan / Pierri](https://www.peakspancapital.com/master-classes/the-ultimate-guide-to-homepage-positioning)) |
| **Too many audiences** | One hero addresses developers, executives and several departments at once. The Solutions menu sprawls. | Hero, navigation, persona tabs | Symptom: **medium–high** | B ([MKT1](https://newsletter.mkt1.co/p/positioning-and-messaging-teardown); [Zendesk AMA](https://sharebird.com/h/product-marketing/ama/zendesk-senior-director-product-marketing-candace-marshall-on-messaging)) |
| **Inconsistent story across touchpoints** | The homepage, pricing tiers, job descriptions, case studies and the demo call describe different ICPs or value. | Cross-reading public assets; a demo call | Symptom: **medium–high**. This is common: 69% of B2B buyers report inconsistencies between a vendor's website and its sellers ([Gartner](https://gcom.pdo.aws.gartner.com/en/newsroom/press-releases/2025-06-25-gartner-sales-survey-finds-61-percent-of-b2b-buyers-prefer-a-rep-free-buying-experience)) | A (base rate) + C |
| **Gap between claims and proof** | Headline claims (enterprise, "30,000+ customers", a new segment) with no matching case studies. | Homepage vs customers page vs job postings | Symptom: **high**. In the Q5 field test: Attio's enterprise logos vs startup-only case studies, and Vanta's public-sector hiring with no public-sector case studies | A (field test) |
| **Claims the product can't back up** (e.g. AI-washing) | Marketing claims that aren't reflected in docs, changelog or product. | Homepage vs docs and changelog | Symptom: **medium** | C |
| **Confusing pricing or packaging** | Many tiers, an unclear value metric, add-on sprawl, plans in a confusing order. | Pricing page, plus history in Wayback | Symptom: **medium–high**, and it matters. In Klue's buyer interviews, over 40% of losses attributed to price were about a confusing pricing structure ([Klue via Marketing Dive](https://www.marketingdive.com/spons/beyond-the-price-tag-the-real-deal-breakers-according-to-your-buyers/733122/)) | B |
| **Positioning churn** | The hero and category claim change substantively every few months. | Wayback snapshots at 12 and 6 months back | Symptom: **high**. Cause: medium (it can be a deliberate pivot) | C |
| **Missing from shortlist channels** | Few or stale reviews, absent from "X vs Y" and "alternatives" results, no comparison pages. | Review sites, searching "\[company\] vs" | Symptom: **medium**. It matters: 94% of buying groups rank their shortlist before talking to sellers, and the first vendor contacted wins 77% of deals ([6sense](https://6sense.com/report/buyer-experience/)) | B |
| **Friction in a product-led funnel** | Demo gates, long forms, a sales call right after self-serve signup. | Sign up yourself | Symptom: **medium**. Inside causes, such as lead routing and qualification, are invisible | C ([Verna](https://www.elenaverna.com/p/examples-of-proven-sales-plays-to)) |

### Problems that look obvious from outside but usually turn out wrong

| Outside reading | What is usually going on instead | Evidence | Grade |
| --- | --- | --- | --- |
| **"The website copy is bad, so they need better messaging."** | An **unmade positioning decision**: who it's for, what it competes against, what it can credibly promise. Copy is downstream of that. Sometimes good positioning is lost when it's turned into copy, but you can't tell which from outside. | [Dunford](https://www.lennysnewsletter.com/p/summary-april-dunford-on-product); [Clay founders](https://review.firstround.com/clays-path-to-product-market-fit) ("we hadn't committed to that ICP"); [Padhu](https://firstimpression.substack.com/p/startup-positioning-problem); 4+ practitioners ("leave the homepage alone for now") | B |
| **"Their messaging is muddled."** | **Executives disagree on the ICP** (founders, CRO, product), or the CEO overrides the positioning. PMM is handed messaging that was never validated. | Zendesk Sr Director: ICP disagreement is "not actually a messaging problem"; 3 independent Reddit PMMs ("almost always internal alignment", [thread](https://www.reddit.com/r/ProductMarketing/comments/1soyfd2)) | B |
| **"They lose deals on price."** | Reps over-blame price. Buyers more often cite product fit, the sales experience, weak differentiation, or confusing pricing rather than price level. Sometimes price really is the cause (PandaDoc). | Sellers' and buyers' loss reasons disagree 50–70% of the time across 150,000 decisions ([Corporate Visions](https://tourial.corporatevisions.com/answers/the-business-case-for-win-loss-analysis-prevent-losing-up-to-53-of-your-deals)). Price ranked 3rd among loss reasons in 3,400+ buyer interviews (Klue). | B (vendor COI) |
| **"They lose to competitors."** | **No decision** accounts for 40–60% of losses, driven more by buyers' fear of a mistake than by loyalty to the status quo. The fix is proof and risk reduction, not more urgency. | [Dixon interview on *The JOLT Effect*](https://customerthink.com/the-problem-of-customer-indecision-and-how-to-get-over-it-interview-with-matt-dixon/) (2.5M calls, 2022) | B |
| **"Low inbound means demand gen or the website is broken."** | The company isn't **known or on the shortlist before buying starts**. Buyers make first contact 61% of the way through the journey, and 78% choose a product they'd heard of before researching. | [6sense](https://6sense.com/report/buyer-experience/); [TrustRadius/Pavilion 2024](https://www.joinpavilion.com/resource/trustradius-2024-b2b-buying-disconnect-report) | B |
| **"Sales needs a better deck or enablement."** | Reps often already run an informal story that works, or don't use the assets they have. The problem is narrative or adoption, not a missing asset. | Sharebird (Circle.so, ServiceNow): shadow calls first; a [messaging matrix that "sits in Google Drive"](https://www.reddit.com/r/ProductMarketing/comments/1soyfd2) | C+ |
| **"Hidden pricing is bad UX."** | Often deliberate for enterprise deals bought through RFPs and buying committees. But some technical buyers walk away, so it depends on the segment. | Hacker News practitioners on both sides | C (disputed) |
| **"It's a messaging problem."** | A **product or product-market-fit problem** that messaging can't fix. | 2 practitioners (a startup PMM; a sales leader) | C |
| **"The list price is what they charge."** | Real prices depend on discounts, multi-year terms and bundles, none of which is visible. Average negotiated discounts were 7–11% off the first quote in 2022–23, and concessions are shifting to term length. | [Vendr Q2 2023](https://www.vendr.com/insights/saas-trends-report-2023-q2); [Vertice Q4 2025](https://www.vertice.one/blog/5-key-software-trends-for-procurement-and-finance-leaders-q4-2025) | B |
| **"Reviews and complaints show a weak product."** | Reviews are biased by solicitation (see Q5). Churn often comes from failed payments or stalled onboarding, not product weakness. | Q5 sources; [Paddle](https://www.paddle.com/resources/payment-failure) (up to 40% of churn from failed payments, no method given) | C |
| **"An outdated website means they don't care about marketing."** | The website lags a strategy shift made after a raise or pivot. The team often knows. | Single unverified account | C |

### Where sources disagree

- **Copy or strategy first?** Copy-focused consultants treat the homepage as the fix. Dunford and founder accounts treat it as downstream of positioning. Kramer sits in between. All agree you can't tell which it is from outside.
- **Hidden pricing.** Some say it's deliberate for enterprise. Some technical buyers say they walk away. The right reading depends on the segment.
- **Is price ever the real loss reason?** Vendor data says reps over-blame it. Case evidence (PandaDoc) shows sometimes it is the reason.

### Claims rejected

| Claim seen | Why it was dropped |
| --- | --- |
| "Only 4 of 15 buyers understood the homepage" (Wynter) | The report states the respondents are AI-generated personas, not real buyers. |
| Reps blame price on 48% of losses vs 23% for buyers; CRM loss fields are 75% wrong | Seen only second-hand (on a vendor blog). No primary page found. |
| "Reps are wrong about loss reasons 85% of the time" (Clozd) | Primary, but single-vendor, and the sample is 1,000 deals for a vendor selling the fix. Not used as a headline figure. Directionally consistent with Corporate Visions. |
| "Buyers spend 17% of their time with suppliers" (Gartner) | 2019 research, and Gartner's page couldn't be opened to verify. |
| "94% of marketing leaders say their brand sounds like competitors" | Search snippet only. |
| Churn percentages from Koji, Usercall, Monetizely | No method or sample. |

### Agent rules

1. **Diagnose symptoms, not causes.** For each target company, list up to 5 visible PMM symptoms from the table above. Give each the exact artifact and URL, and label it "symptom". Never state the cause as fact.
2. **Pair each symptom with its likely inside causes**, using the misreadings table. Generate 2–3 questions to test them, e.g. "Is there agreement on the ICP between sales and product?" or "What share of losses are no-decision?"
3. **Weight symptoms that touch buying behaviour higher:** inconsistent story, missing from shortlist channels, confusing pricing, claims without proof. Weight copy aesthetics lower.
4. **In candidate materials and interviews, frame findings as "here's what a buyer sees and what I'd want to learn".** Never write "your messaging is broken". No evidence shows that blunt critiques land well, and inside causes are usually different.
5. **Don't infer loss reasons, pricing levels or churn causes from public data.** Mark them unknowable from outside, and suggest win/loss interviews, deal reviews or call shadowing as the first-90-days plan to find out.

## Q7. What can never be judged from outside, and how much evidence is enough before a candidate calls something a problem?

**Short answer.** From outside, a candidate can never know:

- **why** something is the way it is
- **whether it works**
- any **internal number**
- how **people and money** are organised
- **true buying, loss or churn reasons**
- **what prices customers actually pay**

To describe what an artifact says, one dated, first-hand source is enough. Calling something a *problem* takes a higher bar:

1. Evidence from **at least two independent sources of different types**, each within its freshness window.
2. A check that the issue isn't simply normal for a company at that stage.
3. One plausible innocent explanation, stated alongside it.
4. The finding framed as a hypothesis or question, never a verdict.

No hiring manager we found gives a numeric rule. The thresholds below come from intelligence and journalism sourcing standards plus our own measurements of how fast public sources go stale.

### Evidence base

- **Sourcing standards (A):**
  - US intelligence analytic and sourcing standards: [ICD 203](https://archive.dni.gov/files/documents/ICD/ICD-203.pdf) and [ICD 206](https://archive.dni.gov/files/documents/ICD/ICD-206.pdf)
  - [Sherman Kent on estimative language](https://www.cia.gov/resources/csi/static/Words-of-Estimative-Probability.pdf)
  - the Admiralty source-grading code
  - the [Reuters Handbook of Journalism](https://www.mediareform.org.uk/wp-content/uploads/2015/12/Reuters_Handbook_of_Journalism.pdf)
  - [triangulation guidance](https://www.casrai.org/guides/triangulation-in-research)
  - [Tetlock's outside-view findings](https://aiimpacts.org/evidence-on-good-forecasting-practices-from-the-good-judgment-project/)
- **Staleness measurements (A for the samples; 6 Oct 2026):**
  - homepage and pricing-page changes for 16 B2B SaaS companies over 21 months (Wayback)
  - G2 vs official pricing for 7 companies
  - survival of 6,255 job postings across 26 company job boards
- **Hiring side (B/C):** about 10 PMM leaders and hiring managers on Sharebird and Reddit on how candidate critiques land; four sources on confidentiality.

### Part 1: what can never be judged from outside

No outsider has first-hand knowledge of these, so they rate "reliability cannot be judged" (Admiralty grade F). **A** for the principle, from ICD 203 and Reuters.

| Never claim | Examples | Why not | What the candidate may say instead |
| --- | --- | --- | --- |
| **Intent and causation** | "Your messaging is confused because the team disagrees"; "you hid pricing because it's uncompetitive" | An inconsistency may be a deliberate segment test, a page mid-migration, or an accepted trade-off. Q6 shows inside causes usually differ from outside guesses. | "Your homepage leads with X while your pricing page leads with Y. I'd want to understand whether that's intentional." |
| **Internal performance metrics** | Win rate, pipeline, conversion, CAC, churn, NRR, ACV mix, a private company's ARR | Not published. Press "ARR" is unaudited (Q5). Public companies disclose only what is in filings. | Quote filings verbatim for public companies. For private ones, say "not visible from outside". |
| **Whether something is working** | "This campaign isn't working"; "the launch flopped" | Needs outcome data. Reviews and social posts are self-selected samples. | "Here's how I'd measure whether it's working." |
| **Real loss, churn and buying reasons** | "You lose on price" | Even reps get these wrong half the time or more (Q6). | "Public reviews mention X. I'd test that against win/loss data." |
| **Prices actually paid** | "You're too expensive vs Y" | Discounts, term length and bundles are invisible (Q6). | Compare *list* packaging and value metric only. |
| **People, org and budget** | Who owns positioning, team quality, morale, politics, budget, headcount plans | Glassdoor is a biased sample (Q5). A job posting may already be filled, be a backfill, or be speculative. | "The open role suggests investment in X." Describe the posting, not the team. |
| **Roadmap and strategy beyond what's stated** | "You're about to move upmarket" | Only the company knows. Signals are directional at best (Q4). | "Your recent hiring and launches point toward X. Is that the direction?" |
| **Customer mix and ICP effectiveness** | "Your best customers are enterprise" | A logo wall is not the revenue mix (Q5). | "Your public case studies skew to X." |
| **Anything "current" seen only in an old capture** | Quoting a pricing page from 8 months ago as today's pricing | Pages change fast (recency table below). | Re-check it live, or label it "as of \[date\]". |

### Part 2: how much evidence is enough

**Tag every claim with one of three labels** (adapted from ICD 203, which requires separating information from "assumptions or judgments"):

| Claim type | Definition | Minimum evidence | Example |
| --- | --- | --- | --- |
| **Observed** | What a public artifact says | 1 first-hand source (the company's own page, filing or posting), captured live or within its recency window, with URL and capture date | "Your pricing page (6 Oct 2026) gates SSO to Enterprise." |
| **Inferred (a problem or pattern)** | A judgment drawn from observations | At least 2 independent sources of different types (see below), all within their windows. Plus a check against the norm for the company's stage, one innocent alternative explanation, and a single confidence term. | "It's likely that your enterprise story is under-supported: your homepage claims enterprise, but none of your 9 public case studies are enterprise, and your AE postings are mid-market." |
| **Assumed** | A premise you can't check | State it explicitly as an assumption | "Assuming your goal this year is expansion revenue…" |

**What counts as "independent" and "different types":**

- **Three types of source**, which fail for different reasons:
  1. The company's own voice: homepage, pricing, docs, job descriptions, filings.
  2. Customer voice: reviews, community threads, public case-study quotes.
  3. Third-party artifacts: analyst notes, press with original reporting, comparison data.
- "What matters is the independence of the sources' weaknesses, not how many sources there are" ([CASRAI](https://www.casrai.org/guides/triangulation-in-research)). Three G2 reviews are still one type of source.
- **Copies and rewrites of one original count as one source.** A press release, its TechCrunch rewrite and the CEO's LinkedIn repost are one source. So is a review syndicated from G2 to Capterra. This is "circular reporting", a known intelligence failure. **A**
- **Rate the source and the claim separately.** The company's own page is a reliable source for what the page says, and weak evidence of why. **A** (Admiralty code)

**Recency windows, measured 6 Oct 2026.** A for the samples; the windows themselves are our inference from the data.

| Source | Cite as "current" only if | Measured staleness |
| --- | --- | --- |
| Pricing page / tiers / value metric | Checked live, or under 3 months old. Over 6 months, use it only as history. | 57–71% of 14 companies changed pricing substantively within 6 months, and 80–100% within 12. Examples: Linear $8/$14 → $10/$16; Vanta's tiers renamed. Also [PricingSaaS](https://www.growthunhinged.com/p/state-of-saas-pricing-changes-2024): 42% changed prices in 9 months of 2024. |
| Homepage headline / positioning | Under 3 months. Older captures only show how the positioning evolved. | 56% of 16 changed the H1 within 6 months, and 75% within 12. Many shifted to "agents/AI" framing. |
| Third-party pricing (G2, Capterra) | **Never on its own.** Confirm against the official page. | 4 of 7 G2 pricing pages were wrong and 1 was incomplete. Most "pricing last updated" dates were 2–3 years old. |
| Customer counts | Under 6 months, with the source and date stated | Vanta's count went from 14,000+ to 16,000+ in 9 months. Definitions differ across sources (Attio: 5,000 vs 30,000+). |
| Funding / valuation | Under 6 months, then check for a newer round | Median 183 days between rounds (11 gaps). Wikipedia was about a year behind in 1 of 8 companies. |
| Job postings | Posted under 60 days ago, **or** confirmed live in the company's job-board feed today | Share still live, by age: 82% at 0–30 days, 44% at 61–90, 20% at 91–120. A live posting over 120 days old may be evergreen. |
| Reviews and community complaints | Last 12 months, and repeated by independent reviewers | Inferred from how fast pricing and products change. Not measured directly. |
| 10-K / 10-Q | The latest filing | Quarterly. |

**What doesn't count as evidence:**

| Doesn't count | Why |
| --- | --- |
| One review, one Reddit thread, one LinkedIn post | An anecdote. It can start a hypothesis, never support a claim. Never write "reviews say" when you have one review (Reuters: "Never cite sources in the plural when you have only one"). |
| Review star averages or volume; traffic estimates; LinkedIn headcount levels | Biased or inaccurate (Q5). Use as direction only. |
| Glassdoor and anonymous posts about internal matters | Grade F for internal facts. Polarised, self-selected samples. |
| Third-party copies of company facts (G2 pricing, Crunchbase, Wikipedia) | Measured as stale. Always go to the original. |
| Copies and rewrites of one original | Count as one source. |
| AI-generated summaries or "analysis" | Not a source. Trace every claim to the artifact. Hiring managers screen for plagiarism and AI-padded work. |
| Anything without a capture date | You can't show it is current. |
| Information from a former employer, or under NDA | Not evidence a candidate may use at all (see Ethics). |

**Express confidence on one scale.** Use the ICD 203 terms, which cover 1–99%. Use only the middle bands:

- "roughly even chance" (45–55%)
- "likely" (55–80%)
- "very likely" (80–95%)

An outsider should almost never claim "almost certain" about anything except what an artifact says. Ban hedges like "seems to be struggling" and "a serious possibility", which readers interpret very differently ([Kent](https://www.cia.gov/resources/csi/static/Words-of-Estimative-Probability.pdf)). **A**

### How the claim should be framed

- **Hiring managers invite critique, but as a hypothesis.** "Please tell me where I'm mistaken, but I assume the objectives are…" was cited as the best answer a PMM leader had heard ([Goldman, Sharebird](https://sharebird.com/h/product-marketing/q/what-is-your-favorite-product-marketing-interview-question-and-the-best-answer-youve-heard)). Other advice: state assumptions "both on the slide and in your talk track", call rewrites hypotheses with a validation step, and lead with something the company does well. **B** (6+ sources)
- **They know you lack context.** A candidate is "never going to get to the level of knowledge as someone in the company" (CMO, Iterable). A deck built on the one public customer story got "ripped apart" for missing internal proof. **B/C**
- **Give the company a chance to answer.** Reuters: "Always give people, companies or organisations the chance to answer", and try to *disprove* your own story first. **A**
- **Check the norm for the stage before calling it a problem.** Anchor on what's normal for companies at this stage, then adjust ([Tetlock](https://aiimpacts.org/evidence-on-good-forecasting-practices-from-the-good-judgment-project/)). A repositioning in progress, a pricing change or a thin blog is common. A trait that's both common and possibly deliberate isn't a problem. **A**

### Ethics

- **Never use or share a former employer's confidential data**: metrics, roadmaps, win/loss data, customer names. Interviewers treat it as an immediate red flag ("could leak their secrets too"). One PMM interviewer advises changing the numbers in any example ([RocketBlocks, Lyft PMM](https://www.rocketblocks.me/blog/pmm-homework-assignments.php)). **B**
- **Misrepresentation to obtain information is "improper means"** under US trade-secret law ([18 U.S.C. §1839](https://www.law.cornell.edu/uscode/text/18/1839)). Reverse-engineering public artifacts is lawful. Don't pose as a prospect to get pricing or a demo, and don't pump a target's employees for internal information. The competitive-intelligence ethics code requires disclosing your identity and purpose. **A**
- **Keep take-home assignments confidential.** Don't post them publicly. **C**

### Where sources disagree

- **Two sources vs one first-hand source.** Reuters accepts one first-hand source. Triangulation guidance counts independent weaknesses. Our resolution: one first-hand source is enough to describe an artifact; two independent types are needed to infer a problem.
- **Should candidates critique the company at all?** Some PMM leaders ask candidates directly what the company could do better. Others oppose company-specific messaging tasks as unfair without context. Either way, the framing rules above apply.

### Claims rejected

| Claim seen | Why it was dropped |
| --- | --- |
| "90% of competitive intelligence is public" | Traced only to secondary sources. |
| G2's "Last updated" banner as proof the prices are current | It refers to the AI summary. Price data was 2–3 years old on 5 of 6 pages. |
| Survival of currently indexed postings (30 of 30 live) as proof that postings stay open | Biased: it was measured only on postings live today. The Wayback-based survival curve replaces it. |
| Specific source-count rules from coaches ("always use 3 sources") | No method, and contradicted by the independence principle. |

### Agent rules

1. **Block forbidden claim types.** Before any candidate output (cover letter, outreach, interview deck), scan for claims about intent, internal metrics, effectiveness, loss or churn reasons, prices paid, org or budget, unstated roadmap, or revenue mix. Rewrite them as observations plus questions, or delete them.
2. **Label every claim** Observed, Inferred or Assumed, with URL, capture date and source type. An Inferred claim must cite at least 2 independent source types within their windows, a stage-norm check, one innocent alternative, and an ICD 203 confidence term.
3. **Apply the recency table automatically.** Re-fetch pricing, homepage and job postings live before use. Never cite G2, Crunchbase or Wikipedia facts without confirming them on the company's own page. Mark older captures "as of \[date\] (historical)".
4. **Collapse copies to one source** (press release, its rewrites and reposts; syndicated reviews) before counting.
5. **Frame critiques as hypotheses:** lead with a strength, state assumptions on the slide and aloud, add "here's how I'd validate it", and invite correction.
6. **Refuse to use confidential or NDA information** from the candidate's past employers. Strip real numbers from portfolio examples unless they're already public. Never generate outreach that misrepresents the candidate's identity to get information.

## Q8. If you wanted one target company to remember you, what exactly would you build?

**Short answer.** Build a **one-page, company-specific "proof-of-work brief"** of about 800–1,000 words including evidence tags. It does three things:

- reads the company's positioning for the exact role
- tests 2–3 hypotheses
- delivers **one asset they could ship**

Add a **Loom of 2 minutes or less** that screen-shares the gap. Send both with a **note of 100 words or less** to the named hiring manager, through a referral if one exists, *alongside* a formal application. Don't send an unsolicited 30-60-90 plan, SWOT or full GTM plan. Expect **8–12 hours of human time**, including at least 1 hour re-verifying every claim live.

**Evidence caveat:** we found **no verified case of a B2B PMM hired from an unsolicited teardown.** The recommendation combines:

- hirer-stated preferences (B)
- work-sample and attention research (A/B)
- a timed build of a real example (A for that build)

### Evidence base

- **Hirer accounts.** About 15 credible posts and Sharebird answers on proactive work, including PostHog's marketing hiring post, PMM leaders at Freshworks, Atlassian and Honeycomb, recruiters and founders. Two documented public cases: Mufleh/Airbnb (reported by Fortune, 23 Apr 2015, including its correction) and Brownstein's Google-ads stunt (2010).
- **Research:**
  - [Sackett et al. 2022](https://www.Gwern.net/doc/statistics/meta-analysis/2021-sackett.pdf) on what predicts job performance
  - [ResumeGo](https://resumego.net/research/cover-letters/) cover-letter field experiment
  - email and InMail reply data: [Boomerang](https://blog.boomerangapp.com/2016/02/7-tips-for-getting-more-responses-to-your-emails-with-data/), [Gong](https://www.gong.io/blog/do-execs-really-reply-to-cold-email-here-s-what-the-data-says), [LinkedIn](https://www.linkedin.com/business/talent/blog/talent-strategy/these-inmails-get-best-response-rates), [Hunter.io](https://hunter.io/the-state-of-cold-email-2025)
  - [Chicago Booth personalisation experiment](https://www.chicagobooth.edu/review/open-name-why-personalized-email-subject-lines-work)
  - [NN/g reading research](https://www.nngroup.com/articles/how-little-do-users-read/)
  - Wistia video-length data
  - [referral hiring study](http://www.aeaweb.org/conference/2014/retrieve.php?pdfid=722)
- **Timed build (7 Oct 2026).** A brief and a Loom script for Vanta's live *Product Marketing Lead – EMEA* posting, built under the Q7 evidence rules. Files are in the session scratchpad (`q8_artifact_vanta.md`, `q8_loom_script.md`, `q8_buildlog.csv`).

### Why a work sample, and why company-specific

- **Showing applied work beats describing yourself.** In the 2022 re-analysis of hiring predictors (correlation with later job performance):

  | Predictor | Correlation |
  | --- | --- |
  | Structured interviews | .42 |
  | Job knowledge | .40 |
  | Work samples | .33 |
  | Years of experience | .07 |

  **A** ([Sackett et al.](https://www.Gwern.net/doc/statistics/meta-analysis/2021-sackett.pdf)). So the brief should show applied analysis of *their* problem, then hand the interviewer questions that seed a structured conversation.
- **Tailoring pays.** Company-specific cover letters got about 53% more callbacks than no letter in a 7,287-application field experiment. Generic letters added little. **B−** ([ResumeGo](https://resumego.net/research/cover-letters/), vendor, 2020)
- **Specific, not gimmicky.** Even uninformative personalisation (the recipient's name in a subject line) raised opens by about 20% in randomised trials. **A** ([Sahni et al.](https://www.chicagobooth.edu/review/open-name-why-personalized-email-subject-lines-work))
- **Hirers ask for critique, not plans.** PostHog: "Applying for a product marketing role? Tell us what you'd change about our positioning" ([post](https://posthog.com/blog/how-to-get-hired-marketing)). Three PMM leaders say unsolicited plans and SWOTs "can actually work against you unless specifically requested", because candidates lack context ([Sharebird thread](https://sharebird.com/h/product-marketing/q/do-you-generally-recommend-that-candidates-go-above-and-beyond-in-preparing-for-interviews-by-for-example-putting-together-30-60-90-day-plans-or-a-report-on-the-companyproduct-and-strengthsweaknessesopportunities-to-give-the-interviewer-a-glimpse-into-how-they-think-in-which-situations-do-you-recommend-this-approach-or-not)). **B**

### Format options

| Format | Verdict | Why |
| --- | --- | --- |
| **One-page brief (web doc or PDF) + Loom of 2 minutes or less** | **Build this** | The doc carries the evidence tags and links, which slides can't. The Loom makes the gap visible on screen in seconds. Hirers and recruiters cite short Looms (60 seconds to 4 minutes) moving candidates up the pile. **B** |
| Short Loom alone | Good add-on, weak alone | Works as a hook, but carries no checkable evidence. A minority of hirers dismiss Looms entirely. |
| Slide deck | Skip for async | Built for presenting, not one reader. Investors spend about 3½ minutes per deck on average ([DocSend/HBS, 2015](https://techcrunch.com/2015/06/08/lessons-from-a-study-of-perfect-pitch-decks-vcs-spend-an-average-of-3-minutes-44-seconds-on-them)). Hides tables and sources. |
| Company-styled microsite ("hire me" page) | Only with strong design skills and an extra 10+ hours | Memorable: Mufleh's Airbnb page got the CEO's attention and an interview, but no offer. The cost is high for one company. |
| Unsolicited 30-60-90 plan, SWOT or full GTM plan | **Avoid** | Three PMM leaders say it lacks context and can backfire. Others call it baseline, not differentiating. Full plans draw "free consulting" resentment. |
| Large redesign of their product or site | Avoid | Often admired publicly but ignored for hiring (e.g. a viral 2017 redesign got no interview). |

### Sections and length

The Vanta build confirmed this structure. Readers take in only 20–28% of words on a page ([NN/g](https://www.nngroup.com/articles/how-little-do-users-read/)), so every heading must state its point.

| # | Section | Words | What goes in it |
| --- | --- | --- | --- |
| 0 | **Headline** (visible in the first 10 seconds) | 10–15 | Company name plus the one insight, e.g. "Vanta EMEA: the proof exists, it isn't on the pages yet" |
| 1 | Why this role, why now | ≤50 | Tie to the live posting and a dated signal (Q4) |
| 2 | What you do well | 60–100 | One strength, with evidence. Lead with it. |
| 3 | What I see | 200–300 | 3 *Observed* findings (URL and capture date), each specific to the role's remit |
| 4 | Hypotheses | 150–250 | A table: hypothesis, basis (2+ source types), innocent alternative, confidence term, 30-day test |
| 5 | **One sample asset** | 120–200 | Something shippable: a rewritten proof block, value proposition, launch one-pager, battlecard outline or talk track |
| 6 | 3 questions for our conversation | 40–60 | Questions that seed a structured interview |
| 7 | Who I am | ≤50 | 3 lines plus 2 proof links (portfolio, past results with confidential numbers changed) |
| — | Optional 30/60/90 | ≤100 | Only as next steps tied to the hypotheses. Never a standalone plan. |

**Total:** about 800–1,000 words. Evidence tags add about 25% to section 3, so budget for them. A reader should get the gist in 3–4 minutes.

**Loom:** 2 minutes or less. Engagement falls sharply between 2 and 3 minutes (Wistia 2016, 564,710 videos; vendor), and sub-1-minute videos engage best in 2026 data. Screen-share the artifact next to the company's page. Skip the face-to-camera intro.

### What the build showed

- **The most valuable content is one specific, checkable gap and the asset that closes it.** In the build, Vanta's NIS 2 page showed only a US audit firm's quote. Yet its own library holds EMEA customer stories on the same regulations: BVNK ("Two months to DORA") and Noventiq ("DORA readiness became a sales accelerant"). The asset was a rewritten proof block for that page.
- **The least valuable sections were a generic 30/60/90 and a hook that just counted open roles.**
- **Verification is not optional.** Our own re-check caught two errors in the build:
  - The headline observation was half wrong. The DORA page *does* carry a BVNK testimonial, which the automated page read missed. Only the NIS 2 page fit the claim.
  - Earlier research had said Vanta lacked EMEA proof. In fact 32 of its 117 customer stories are EMEA-based.

  Both would have embarrassed the candidate. **A** (for this build)
- **The evidence rules cut real material.** The competitor comparison was dropped because competitors' pages were blocked or missing. Claims about why the company does what it does, and about traffic or pipeline, were turned into hypotheses.

### How long it takes

These are human estimates from the build log, for a mid-senior PMM. The agent itself took about 6 minutes.

| Step | Hours |
| --- | --- |
| Live re-checks: posting, site, pricing, regulation and product pages | 1.5 |
| Proof and customer-story review (sampling about 20 stories by hand) | 2.5 |
| Events, localisation, competitors | 0.7 |
| Writing sections 0–4 and 6–7 | 3.0 |
| Sample asset (text, plus a simple visual mock-up) | 1.5–3.0 |
| Loom: script, 3–5 takes, light edit | 1.5–2.0 |
| **Total** | **about 10–12 hours.** With an agent doing research and drafting, about 3–4 hours remain for verification, judgment, the asset and recording. |

### How to deliver it

- **Route: referral first.** Referred applicants are hired at roughly twice the rate or more of non-referred ones across nine large firms **A−** ([Burks et al.](http://www.aeaweb.org/conference/2014/retrieve.php?pdfid=722)). Otherwise send it to the named hiring manager, and apply formally as well. Don't DM asking to "just chat"; PostHog says that "often actively works against you".
- **The note:**
  - **Length:** 100 words or less by email, or under 400 characters on LinkedIn. Replies drop above about 100 words ([Gong](https://www.gong.io/blog/do-execs-really-reply-to-cold-email-here-s-what-the-data-says)), and short InMails get about 22% more replies ([LinkedIn](https://www.linkedin.com/business/talent/blog/talent-strategy/these-inmails-get-best-response-rates)).
  - **Subject:** 1–4 words, including the company name.
  - **Content:** one link and one specific ask, e.g. "Worth 20 minutes on the NIS 2 page idea?"
  - **Sending:** individually, never in bulk.
  - **Grade:** B (vendor data).
- **Follow up up to 3 times, then stop.** Follow-ups lift replies, with diminishing returns after 3 ([Hunter.io](https://hunter.io/the-state-of-cold-email-2025)). Pushy multi-channel chasing gets candidates blocked.
- **Never reuse it.** A Loom or brief recorded for another company is an instant reject.

### Where sources disagree

- **30-60-90 plans:** a Tableau CMO always brings one. Freshworks, Atlassian and ex-Honeycomb PMM leaders say unsolicited plans backfire. The brief above includes next steps only as a short follow-on from the hypotheses.
- **Loom:** most recruiters and founders like them, and a minority dismiss them. So the brief must stand on its own without the video.
- **Bold vs careful:** PostHog says "Get weird with it". Freshworks and Atlassian say context comes first. A critique plus an asset, framed as hypotheses, satisfies both.

### Claims rejected

| Claim seen | Why it was dropped |
| --- | --- |
| "A PMM teardown got me hired" stories | None verified in this research. |
| Correction: PostHog's "safe takes are worse than wrong ones" | Wrongly rejected at first. The quote \*is\* in the post; an earlier case-sensitive search missed it. Re-verified 7 Oct 2026, so it stands as evidence that PostHog rewards bold, specific points of view. |
| "Recruiters spend 7.4 seconds on a resume" as hard fact | Vendor study with no published sample. Used only as "make the point land in the first 10 seconds". |
| "Video in email gets 5× replies" (Vidyard), "71% of employers weigh portfolios" | Vendor case studies or unopened pages. |
| Mufleh "got hired by Airbnb" | Fortune's correction: she got an interview, not an offer. |

### Agent rules

1. **Produce the brief with the fixed sections 0–7**, 800–1,000 words including tags, every heading stating its point. Refuse to generate an unsolicited standalone 30-60-90, SWOT or full GTM plan unless the company asked for one.
2. **Pick the gap and the asset from the role's remit.** Search the posting for its responsibilities, then find one Observed, checkable gap on the company's own pages and draft one shippable asset that closes it.
3. **Re-verify every Observed claim live, in a rendered browser view, just before sending.** Static HTML misses scripted content. Block sending if any claim fails, and log it.
4. **Draft a Loom script of 2 minutes or less** (about 250 words): hook, gap shown on screen, asset, one question.
5. **Draft the delivery note:** 100 words or less, a 1–4 word subject with the company name, one link, one ask, addressed to a named person. Prefer a referral path, and always pair it with a formal application. Schedule up to 3 follow-ups about 4–7 days apart, then stop. *The spacing is our inference.*
6. **Generate a new brief per company.** Never reuse one across companies. Strip confidential numbers from proof links.

## Q9. Without internal data, how do you present conclusions so they sound neither arrogant nor vague?

**Short answer.** Be **bold about structure, flat about facts, calibrated about inferences, and humble about context.**

1. **Lead with your answer** (avoids vagueness).
2. **State what you observed plainly, with its source.**
3. **Put any hedge on the interpretation only**, using a likelihood word or a first-person "my read". Never use self-doubt.
4. **Show your assumptions and what would change your mind.**
5. **Hand it over as a question to the person who has the inside view** (avoids arrogance).

Arrogance comes from imposing verdicts on things you can't see. Vagueness comes from hedging facts, stacking qualifiers, or refusing to commit.

### Evidence base

- **Peer-reviewed research (A/B).** Studies on:
  - confidence and credibility ([Gaertig & Simmons 2018](https://www.psychologicalscience.org/journals/psychological-science/0956797617739369/), 11 studies, N=4,806; Tenney et al. 2007; Price & Stone 2004; Anderson et al. 2012)
  - hedges ([Durik et al. 2008](https://api.crossref.org/works/10.1177/0261927X08317947); [Blankenship & Holtgraves 2005](https://api.crossref.org/works/10.1177/0261927X04273034); [Oba & Berger 2026](https://api.crossref.org/works/10.1002/jcpy.70026))
  - numeric vs verbal uncertainty ([van der Bles et al. 2020](https://api.crossref.org/works/10.1073/pnas.1913678117), 5 experiments, n=5,780)
  - asking advice and questions ([Brooks et al. 2015](https://api.crossref.org/works/10.1287/mnsc.2014.2054); [Huang et al. 2017](https://gwern.net/doc/psychology/novelty/2017-huang.pdf))
  - feedback framing ([Yeager et al. 2014](https://sparq.stanford.edu/sites/g/files/sbiybj19021/files/media/file/yeager_et_al._2014_-_breaking_the_cycle_of_mistrust.pdf))
  - the assertiveness penalty for women (Williams & Tiedens 2016 meta-analysis)
- **Professional standards (A/B):**
  - Army bottom-line-up-front rule ([AR 25-50](<https://www.maine.gov/dvem/policies/documents/AR%2025-50%20(10%20October%202020).pdf>))
  - [Minto's pyramid](https://www.barbaraminto.com/)
  - the [CIA Tradecraft Primer](https://www.cia.gov/resources/csi/static/Tradecraft-Primer-apr09.pdf)
  - the [IPCC uncertainty guidance](https://www.stat.berkeley.edu/users/aldous/157/Papers/ipcc_uncertainty-guidance-note.pdf)
  - [Amazon's Leadership Principles](https://www.amazon.jobs/content/en/our-workplace/leadership-principles)
  - [Radical Candor](https://www.radicalcandor.com/our-approach/)
  - [Pixar's Braintrust](https://review.firstround.com/spark-creativity-with-these-tips-from-pixars-president/)
  - [Nonviolent Communication, ch. 3](https://nonviolentcommunication.com/wp-content/uploads/2024/12/nvc3-chapter3.pdf)
- **Hirer reactions (B/C).** Sharebird PMM leaders (Tableau, Iterable, ServiceNow, HiredScore, Close), Reddit hiring managers, an Ask a Manager panel, SaaStr. **Thin:** no first-hand account was found of a candidate losing a job for saying "your messaging is wrong".

### Seven rules, with the evidence

1. **Answer first.** Put the main point at the beginning ("bottom line up front", [AR 25-50](<https://www.maine.gov/dvem/policies/documents/AR%2025-50%20(10%20October%202020).pdf>)), as one point with support beneath it ([Minto](https://www.barbaraminto.com/)). Hirers read "surveying the options and landing on the safe middle" as indecision; commit to one hypothesis (Aced PM guide, vendor; C). Several PMM leaders say they look for a candidate's own point of view (ServiceNow, Docker). **A** (standards) + **C** (hirers)
2. **State observations flatly, and hedge only the interpretation.** Hedges on *data statements* hurt how readers judged the argument and the source, especially for scientifically trained readers. Hedges on *interpretations* did not ([Durik et al. 2008](https://api.crossref.org/works/10.1177/0261927X08317947), 2 experiments). Separate observation from evaluation: "When we combine observation with evaluation, others are apt to hear criticism" ([Rosenberg](https://nonviolentcommunication.com/wp-content/uploads/2024/12/nvc3-chapter3.pdf)). **A−**
3. **Use calibrated hedges, never self-doubt.**
   - Advisors who said "not sure" were rated worse. Those who gave ranges, probabilities or "more likely than" were not penalised, and were sometimes preferred ([Gaertig & Simmons 2018](https://www.psychologicalscience.org/journals/psychological-science/0956797617739369/)).
   - High-likelihood hedges ("likely") and owned ones ("I believe", "my read") persuaded about as well as no hedge. Low-likelihood ("might", "could") and general hedges ("it sounds like") reduced persuasion, and the effect ran entirely through how confident the speaker seemed ([Oba & Berger 2026](https://api.crossref.org/works/10.1002/jcpy.70026)).
   - Hesitations, tag questions ("…right?") and filler hedges cancelled the advantage of strong arguments for readers who cared about the topic. A hiring manager reading about their own company is exactly that reader ([Blankenship & Holtgraves 2005](https://api.crossref.org/works/10.1177/0261927X04273034)).
   - **A**
4. **Show the basis: assumptions, confidence and what would change your mind.**
   - The CIA Tradecraft Primer asks analysts to "List and review the key working assumptions", and to name indicators that "'depersonalize' the argument". That shifts the debate from who is right to what we'd expect to see ([Primer](https://www.cia.gov/resources/csi/static/Tradecraft-Primer-apr09.pdf)).
   - The IPCC asks for findings "general enough to reflect the underlying evidence but not so general that they lose substantive meaning", stated as plain fact where the evidence is strong ([guidance](https://www.stat.berkeley.edu/users/aldous/157/Papers/ipcc_uncertainty-guidance-note.pdf)).
   - Hirers agree: "As long as you can explain why your assumptions make sense… they can't… ding you", from a hiring manager with 20+ years of hiring marketers. Four independent sources say to label assumptions on the slide and in the talk track.
   - **A** + **B**
5. **Offer, don't impose, and end with a question.**
   - People judged those who *asked for advice* as more competent on hard tasks ([Brooks et al. 2015](https://api.crossref.org/works/10.1287/mnsc.2014.2054)), and liked people who asked follow-up questions more ([Huang et al. 2017](https://gwern.net/doc/psychology/novelty/2017-huang.pdf)).
   - Unsolicited advice is followed less than requested advice, and giving advice raises the giver's own sense of power, which recipients may sense ([Schaerer et al. 2018](https://api.crossref.org/works/10.1177/0146167217746341)).
   - The hiring panel rewarded a candidate who offered a SWOT with "happy to share it… see what resonates/doesn't". They said an insisting candidate "wouldn't be getting the job" ([Ask a Manager](https://www.askamanager.org/2025/05/a-job-candidate-tried-to-give-us-a-presentation-we-didnt-want-2.html)).
   - **A** (research) + **C** (hirers)
6. **Frame critique against their ambition, not their failure.**
   - Feedback paired with "very high expectations and I know that you can reach them" more than tripled revision rates in one group of students. Praise-first buffers did not help ([Yeager et al. 2014](https://sparq.stanford.edu/sites/g/files/sbiybj19021/files/media/file/yeager_et_al._2014_-_breaking_the_cycle_of_mistrust.pdf)). This is an education setting, so applying it to hiring managers is an extrapolation.
   - Pair challenge with evident care ([Radical Candor](https://www.radicalcandor.com/our-approach/)).
   - Present notes without authority, so nobody has to be defensive ([Pixar Braintrust](https://review.firstround.com/spark-creativity-with-these-tips-from-pixars-president/)).
   - Keep your draft "different… but not drastically different" from their current messaging (Tableau CMO, Sharebird).
   - **B/C**
7. **Calibration protects you when you're wrong.**
   - Confidence wins *until* an error is exposed. Then confident sources lose more credibility than tentative ones ([Tenney et al. 2007](https://api.crossref.org/works/10.1111/j.1467-9280.2007.01847.x)).
   - Outside-in claims are exactly the kind an interviewer can expose with internal facts.
   - People inflate confidence when they are being evaluated, even after it's punished ([Van Zant 2021](https://www.gwern.net/doc/statistics/prediction/2021-vanzant.pdf)). So the pull to overclaim in an interview is a known bias to resist.
   - **A−**

### The sentence pattern

**\[Observed fact, flat, with source and date\].** My read is **\[conclusion\]**, which I'd call **\[likely / roughly even chance\]**, because **\[2 independent signals\]**. It rests on **\[key assumption\]**. I'd change my mind if **\[specific internal data\]**. **\[Question to the person with the inside view\]?**

Example, from the Vanta build in Q8:

> Your NIS 2 page (checked 7 Oct 2026) uses one testimonial, from a US audit firm. Your own library has EMEA stories on the same regulation. My read is that EU proof isn't yet reaching the regulation pages, which I'd call likely. Two independent signals point that way: the page itself and the posting's ask for region-tailored messaging. It assumes those pages get EMEA traffic. Page-level conversion data would change my mind. Is that page part of the EMEA motion today, or mostly global SEO?

### Phrase bank

| Too arrogant | Too vague | Calibrated |
| --- | --- | --- |
| "Your messaging is broken." | "There might be some opportunities around messaging." | "Your homepage leads with X while pricing leads with Y. My read is the story splits by page. How intentional is that?" |
| "You're losing deals on price." | "Pricing could maybe be a factor for some buyers." | "Pricing is the second most-cited con in recent G2 reviews (link). I can't see win/loss data, so I'd test it before calling it a driver." |
| "You need to rebuild your EMEA strategy." | "It depends on a lot of factors." | "I'd put the EMEA proof gap at likely, based on two signals. The first 30-day test would be…" |
| "Obviously", "clearly", "everyone knows", "always", "never" | "Sort of", "kind of", "just a thought", "…right?", "I'm not sure, but maybe…" | "Likely", "my read is", "more likely than", ranges ("60–70%"), "I'd change my mind if…" |
| "You should", "you must" (directives without authority) | "Significantly", "many customers", "best-in-class" (unspecified intensifiers) | Specific counts and dates: "3 of 9 case studies", "since June" |

Sources:

- The intensifier column draws on Erickson et al. 1978, where intensifiers read as *powerless* speech, and on [Rosenberg](https://nonviolentcommunication.com/wp-content/uploads/2024/12/nvc3-chapter3.pdf), who says "always" and "never" provoke defensiveness.
- Commoncog argues "strong opinions, weakly held" is misused as a licence to stay loud. It recommends stating a confidence level and when you'd re-check instead ([Commoncog](https://commoncog.com/strong-opinions-weakly-held-is-bad/)).

**One confidence vocabulary.** Use the ICD 203 scale from Q7: "roughly even chance" (45–55%), "likely" (55–80%), "very likely" (80–95%). Use one confidence word per claim, not one hedge per sentence. Numeric ranges cost the least trust ([van der Bles et al. 2020](https://api.crossref.org/works/10.1073/pnas.1913678117)). Don't mix in the IPCC scale, which defines "likely" as 66–100%.

### In the room: when you're corrected

- **Expect the "why" and "we tried that" pushback**, and treat it as information. In one documented exchange, the candidate had hedged with "but I don't know what your data is showing". When the interviewer said "no, that's wrong", the candidate laughed it off, the two walked through the history, and they "wound up having a very good discussion" (r/ProductManagement). **C**
- **Update visibly.** "That changes my read. If you've already tested X, my next hypothesis would be Y." Amazon frames this as "work to disconfirm their beliefs" while still being willing to "respectfully challenge" ([Leadership Principles](https://www.amazon.jobs/content/en/our-workplace/leadership-principles)). **A** (as a norm)
- **Don't defend outside-in claims about intent or internal metrics.** You shouldn't have made them (Q7).

### Caveat on who pays a penalty

A 71-study meta-analysis found *explicit* dominance by women (demands, forceful statements) reduced how much people liked them but not how competent they seemed. *Implicit* signals carried no penalty (Williams & Tiedens 2016, [summary](https://www.psychologicalscience.org/news/minds-business/leading-while-female-prepare-to-counter-the-backlash.html)). The owned, evidence-anchored pattern above ("My read, based on X…" plus a question) keeps the substance confident while avoiding explicit dominance. Researchers describe this as a workaround, not a fix. **A−**

### Where sources disagree

- **Is overconfidence punished?** Yes, once an error is exposed (Tenney). No, in some group settings (Kennedy et al. 2013). With no feedback, the overconfident advisor wins (Price & Stone). Interviews can expose errors with internal facts, so calibrated confidence is the safer default.
- **Process only, or a committed answer?** One candidate won by presenting only a framework, "At no point did I give any answers." Others say the safe middle reads as indecision. Resolve it by committing to a hypothesis while showing what it rests on.
- **Answer-first boldness vs humility.** Minto, the Army's bottom-line rule and Bezos's "70% of the information" push early commitment. The CIA, IPCC and NVC push transparency about basis and alternatives. The rules above use both: bold structure, humble claim.

### Claims rejected

| Claim seen | Why it was dropped |
| --- | --- |
| "Expressing uncertainty makes experts more persuasive" (as a general rule) | The research (Karmarkar & Tormala 2010) needs an established expert and strong arguments, and has no large replication. A candidate isn't yet an expert to the hiring manager. |
| Amazon's "no weasel words" ban as an official rule | Found only in unsourced blogs. The principle of being specific is kept on other evidence. |
| "Strong opinions, weakly held" as the model | The original 2008 post is gone, and the phrase is critiqued as licensing loud, unfalsifiable views. Replaced by stated confidence plus what would change your mind. |
| Lists of words to avoid from coaching blogs | No method. Replaced by the hedge research above. |

### Agent rules

1. **Structure every conclusion** in the six-part sentence pattern above: observed fact → owned read → single ICD 203 likelihood term → 2 independent signals → key assumption and what would change your mind → question.
2. **Lint all candidate copy:**
   - *Facts:* strip hedges from Observed facts.
   - *Inferences:* replace low-likelihood or general hedges with calibrated or owned ones.
   - *Words to remove:* tag questions, hesitations, "sort of" and "kind of", intensifiers, absolutes ("always", "never", "obviously", "clearly"), unspecified quantifiers ("significantly", "many"), and directives ("you should", "you must").
   - *Self-doubt:* flag "I'm not sure" and stacked hedges.
3. **Put the bottom line first** in every artifact, Loom and answer: within the first sentence of the doc, and the first 15 seconds of video.
4. **Add an "Assumptions and what would change my mind" box** (3 bullets) to every brief, and end each finding with a specific question.
5. **Frame against the company's own stated ambition** ("Given your push into X…"). Never open with a verdict on the team's work, and never with generic praise as a buffer.
6. **Prepare a correction response for each claim:** "If you've already tested that, my next hypothesis is…". Never defend claims about intent or internal metrics.

## Q10. How does the artifact and presentation change for a PMM, a Senior PMM and a Director — and for demand gen or growth roles?

**Short answer.** The spine stays the same for every role:

- observed facts → hypotheses → one concrete contribution → questions
- calibrated tone (Q9)
- one page, plus a Loom of 2 minutes or less

What changes is **the contribution and the proof attached to it.**

- **PMM:** a shippable messaging or launch asset that proves the craft.
- **Senior PMM:** an asset you clearly own, plus the trade-off you'd make and how you'd measure it.
- **Director:** replace the asset with **three ranked priorities, a "how I'd learn" diagnostic plan, and one commitment you held**. Show how you'd lead, not a finished plan.
- **Demand gen and growth:** become **numbers-literate**:
  - an observed funnel and channel walk-through
  - an experiment backlog with metrics
  - receipts for numbers you owned (commitment vs attainment, budget, CAC)

  At head level, add an efficiency and attribution diagnosis and a budget frame.

### Evidence base

- **Postings (A for those employers).** 315 postings pulled from company job-board APIs on 6–7 Oct 2026:
  - 218 PMM: IC 78, Senior 53, Staff/Principal 55, Director 32.
  - 97 new demand gen and growth from 52 B2B SaaS employers: IC 55, Senior 31, Head 11.
  - Skew: AI-native and dev-tool companies dominate. The demand gen head bucket (n=11) is directional only.
- **Hirer evidence (B/C).**
  - [SaaStr/Lemkin](https://www.saastr.com/top-10-questions-to-ask-a-vp-of-marketing-in-an-interview/) on hiring VPs of Marketing.
  - [First Round/Spivak](https://review.firstround.com/the-playbook-for-hiring-the-right-marketer-at-the-right-time-for-your-startup/) on hiring PMMs and growth marketers.
  - Sharebird PMM leaders: Freshworks, Box, Salesforce, Atlassian.
  - Pavilion, Reddit and Hacker News hirers.
  - Elena Verna and Andrew Chen on growth interviews (2016–2021).
- **Growth field test (A for these cases, 7 Oct 2026).** What's observable from outside at Vanta and Attio, using ad libraries via Apify, sitemaps, public form definitions, pricing, changelogs and job postings. No accounts were created and no forms submitted.

### What postings screen for, by role

% of postings naming each item. **A** (sample).

| Item | PMM IC | PMM Senior | PMM Director | Growth/DG IC | Growth/DG Senior | Growth/DG Head |
| --- | --- | --- | --- | --- | --- | --- |
| Median years required | 5 | 6 | 10 | 5 | 7 | 12 |
| Strong writing / storytelling | 73 | 55 | 50 | 22 | 13 | 27 |
| Strategy / roadmap | 64 | 83 | 88 | 25 | 42 | 55 |
| Pipeline | 37 | 38 | 28 | 69 | 77 | 91 |
| CAC / CPL / CPA | 0 | 0 | 0 | 25 | 16 | 64 |
| Attribution / incrementality | 3 | 2 | 3 | 33 | 52 | 73 |
| Budget mentioned | 1 | 8 | 9 | 44 | 48 | 64 |
| Experimentation / A/B | 22 | 38 | 22 | 55 | 65 | 64 |
| CRM or marketing-automation tools | 5 | 9 | 12 | 53 | 52 | 45 |
| Build / lead a team | 8 | 19 | 59 | 9 | 39 | 55 |
| Exec / board / C-suite | 14 | 34 | 53 | 13 | 29 | 73 |

**What postings ask candidates to show** (hand-coded; only about 8% disclose anything):

- **PMM postings ask for artifacts and writing.** New Relic wants "a portfolio of messaging and content you personally wrote" ([posting](https://job-boards.greenhouse.io/newrelic/jobs/5429208008)). Deepgram wants a portfolio presented in the interview. Attio holds a case-study session with its Head of PMM.
- **Growth and demand gen postings ask for numbers you owned:**
  - "You can point to specific metrics that improved because of work you led" ([Sanity](https://jobs.ashbyhq.com/sanity/4f83e814-9b71-4162-9e28-f0bbbc27667b))
  - "direct ownership (not just oversight) of 6– and 7-figure paid budgets" ([Hex](https://jobs.ashbyhq.com/hex/98482446-835b-46ed-b2fc-00ad9ced8082))
  - "a growth budget with a scale of more than $20M annually" ([Gong Sr Director](https://job-boards.greenhouse.io/gongio/jobs/4691977006))
- **The closest posting to the Q8 brief:** Lovable's growth lead role says "Don't send us a cover letter. Build something on Lovable", plus a short note on the bets it should and shouldn't make in Brazil ([posting](https://jobs.ashbyhq.com/lovable/d5ae0701-9fad-4971-bc90-a57dada936d2)).

### How the brief changes, role by role

|  | PMM | Senior PMM | Director / Head of PMM | Growth / DG (IC–Senior) | Growth / DG Head |
| --- | --- | --- | --- | --- | --- |
| **Section 5 becomes** | One shippable asset: a messaging rewrite, launch one-pager or battlecard outline | An asset you clearly own, plus **one trade-off you'd make and how you'd measure it** | **Three ranked priorities**, a diagnostic plan (who you'd talk to, what data you'd pull), and the first decision you'd expect to make | **An observed funnel and channel teardown, plus an experiment backlog of 3–5 bets.** Each bet has a hypothesis, target metric, rough cost and an incrementality caveat | **An efficiency and attribution diagnosis plus a budget frame**: where you'd look for CAC and payback leaks, and how you'd allocate across channels |
| **Proof to attach** | 2–3 writing samples | A portfolio you personally wrote, with results | One commitment you held and your attainment against it. A team you built (size, outcomes). Your operating rhythm | Numbers you owned: spend managed, pipeline produced or conversion moved, stated as commitment vs attainment and how measured | Budget scale owned, board-level reporting, efficiency and experimentation evidence, team built |
| **Exercise to expect** | Take-home or case exercise (Nylas, Veeva) | Formal assignment or portfolio review; senior leaders say they assign these "for tenured PMM roles" | Strategy conversation and stakeholder panel. Rarely a take-home | Take-home or working session on pipeline and lead-scoring thinking (Attio, Coder). Budget-allocation case | Strategy plus attribution or forecast discussion with execs |
| **Tone shift (from Q9)** | Show craft and enthusiasm for the product | Show judgment: state the trade-off and own it | **Decisive on priorities and their order, humble on facts.** "I don't yet know enough… here's how I'll learn" | Quantified but honest: separate what you observed from what you'd need internal data to know | Board-ready framing. "Attribution is an indicator, not the whole truth" |
| **Backfires** | Not knowing the product; wordiness | Output with no trade-offs or measurement | Unsolicited full 30-60-90 plans; org-chart talk at an early-stage company; claiming to know their internal metrics | Vanity metrics; "I generated $X pipeline" without the commitment, attainment and method; full free audits of their business | Claiming attribution justifies all spend; a plan with no stated goals |

Sources:

- **Product enthusiasm and writing:** the two components Spivak names for PMMs: "Do they light up when they talk about the product and can they write well?" ([First Round](https://review.firstround.com/the-playbook-for-hiring-the-right-marketer-at-the-right-time-for-your-startup/)). **B**
- **Director priorities and commitments:**
  - Lemkin: a new VP of Marketing "will really only do 3 things. Ask them what those top 3 are."
  - Also Lemkin: "What 'commit' did you hold in your last roles? How much of it did you meet?" ([SaaStr](https://www.saastr.com/top-10-questions-to-ask-a-vp-of-marketing-in-an-interview/)). **B**
  - Sharebird VP PMMs probe operating rhythm and leading people who don't report to you.
  - An early-stage red flag (First Round): a senior candidate who spent much of the interview on how she structured her team.
- **Growth funnel walk-through:** "If you get to an interview with a growth marketer who hasn't gone through your product's signup flow, it's over", and "What would be the first experiment you'd run for our website?" ([Spivak](https://review.firstround.com/the-playbook-for-hiring-the-right-marketer-at-the-right-time-for-your-startup/)). **B**
- **Unsolicited 30-60-90 plans:** PMM leaders at Freshworks, Atlassian and ex-Honeycomb advise against them unless asked (Q8 sources). One talent leader outside marketing argues a specific one-page plan breaks ties among finalists. **B vs C**

### What a growth candidate can and can't see from outside

Field test on Vanta and Attio, 7 Oct 2026. **A** (these cases).

| Credible from outside | Example from the test | Misleading unless corrected |
| --- | --- | --- |
| **Which channels are set up** | Vanta's public demo-form definition captures click IDs for 7 ad networks plus first- and last-touch UTMs and data enrichment | Tracking a channel doesn't mean it's funded |
| **Offer and message patterns in ads** | Attio runs one "80% off" ad in versions for each major VC firm's portfolio companies, pointing to its startups programme | Ad count isn't spend: versions inflate counts, and libraries show only impression bands |
| **Landing-page testing** | 89 dated paid landing pages in 9 languages (Attio) | An old page isn't necessarily live |
| **SEO architecture** | Vanta: 9 compare pages, 309 gated downloads, 237 programmatic pages; Attio: 23 "best CRM for X" pages and no "vs" pages | Sitemap "last modified" isn't a publish date; page counts aren't traffic |
| **Funnel friction and motion** | Vanta: no prices, every tier routes to a demo. Attio: free plan, public prices, 14-day trial with no card | — |
| **Sponsorships and partners** | Named landing pages for podcast and newsletter sponsorships; AWS Marketplace listing (Vanta) | — |
| **Hiring scope** | Attio's Demand Gen Lead covers mid-market and enterprise ABM and field events, which signals the upmarket move | A posting is intent, not current reality |
| **Ad libraries via Apify** | LinkedIn, Google and Meta libraries returned data (correcting Q5, where direct access was blocked) | **Name collisions:** "Vanta" matched several unrelated brands. Search by page or company ID |

**Never claim from outside (growth edition of Q7):**

- CAC and payback
- stage-by-stage conversion rates
- pipeline by source and attribution
- channel budgets and ROI
- paid vs organic split
- retention and expansion
- lifecycle email performance
- SEO traffic and rankings
- which experiments worked

Frame each one as a bet plus "the internal metric I'd need to confirm it".

### Where sources disagree

- **Homework at senior levels:** some candidates say a take-home is "insulting" past about 5 years of experience. A hiring manager says skipping a presentation for a $250k role would be disqualifying. Senior PMM leaders do assign exercises for tenured roles. Expect one, and cap the effort.
- **Should a PMM apply for Head of Marketing?** Lemkin warns against hiring a PMM or "strategist" to run demand gen. PMMs targeting head-of-marketing roles must show pipeline ownership, not just narrative.
- **Unprompted 90-day plans for directors:** most PMM leaders say no. One cross-industry talent leader says a specific one-pager breaks ties. The middle path is the "three priorities + how I'd learn" section above.

### Claims rejected

| Claim seen | Why it was dropped |
| --- | --- |
| An MKT1 quote that you shouldn't assign 30-60-90 plans because they need inside knowledge | The source couldn't be located. The same point stands on the Sharebird PMM leaders' evidence. |
| Elena Verna wants candidates to "rip the product apart" | A second-hand paraphrase that couldn't be verified. The verified Spivak quote makes the same point. |
| Ad counts or days served as evidence of spend or performance | Libraries show impression bands only, and always-on search ads inflate the duration. |
| Generic "growth audit" templates from agencies | Conflict of interest, with no hirer evidence. |

### Agent rules

1. **Detect the role family and level** from the posting, using Q3's rules plus the table above: requirements like writing, strategy, pipeline, CAC, attribution, budget and team size. Select the brief variant accordingly.
2. **PMM IC:** keep the Q8 brief. Senior: add a trade-off line and a measurement line to the asset, and attach 2–3 owned samples.
3. **Director or Head:**
   - Replace the asset with three ranked priorities plus a diagnostic plan.
   - Add one held commitment with attainment, and the team built.
   - Never generate a full unsolicited 30-60-90 plan or an org chart.
   - Tone: decisive order, humble facts.
4. **Growth or demand gen:**
   - Build the brief from the growth observability table. Record ad-library searches by company or page ID, with capture dates.
   - Produce 3–5 experiment bets, each with hypothesis, metric, rough cost and the internal data needed to confirm it.
   - Rewrite every metric claim on the candidate's resume as "commitment → attainment → how measured".
5. **Growth or demand gen head:** add an efficiency and attribution diagnosis and a channel-allocation frame, and show the budget scale owned. Block any claim about the target's CAC, conversion, attribution or spend.
6. **When a PMM targets a demand gen or head-of-marketing role,** require pipeline-ownership evidence in the materials. If none exists, flag it as a high-risk move (Q2).

## Q11. Strong take-homes, portfolio pieces and teardowns, and what makes work feel AI-generated vs the candidate's own thinking

**Short answer.**

**Examples.** This knowledge base was written by an AI, so there is no personal portfolio to share. Below are **12 public examples, checked live on 7 Oct 2026**, plus an anonymised worked example built during this research. **No openly accessible take-home published by a PMM candidate was found.** The best models are practitioner case studies built from public evidence, plus prompts and criteria published by hiring managers.

**AI vs own thinking.** Research shows people can't reliably tell AI text from human text by feel, and detectors are unreliable and biased against non-native writers. So "feels AI" really means:

- **generic** and interchangeable with other submissions
- **unverifiable or wrong** specifics
- **no visible choices**
- **can't be defended live**

"Own thinking" means:

- **checkable, company-specific facts**
- **a committed, non-obvious thesis with what you'd give up**
- **a visible process, with AI use disclosed**
- **holding up under follow-up questions**

### Part 1: vetted public examples

Rubric from Q7–Q10, scored out of 7:

1. Sourced company facts
2. Observation kept separate from inference
3. Calibrated or stated assumptions
4. A concrete asset or recommendation
5. Trade-offs
6. Answer first, skimmable
7. No claims about internal metrics or intent

| Rank | Example | Author / credential | Date | Type | Score | Why it's strong | Caveat |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | [How We Used April Dunford's 10-Step Method to Overhaul Positioning at Userlist](https://userlist.com/positioning-overhaul/) | Jane Portman, Userlist co-founder | Nov 2022 | Positioning case, own company | 6/7 | Before and after positioning; four named competitive alternatives; a deliberate "small pond" choice; admits the positioning later reverted | Insider account; outcome is qualitative; no stated confidence |
| 2 | [The Greatest Sales Deck I've Ever Seen](https://medium.com/the-mission/the-greatest-sales-deck-ive-ever-seen-4f4ef3391ba0) | Andy Raskin, strategic-narrative consultant | Sep 2016 | Narrative teardown (Zuora) | 5/7 | Rebuilt **only from public material** out of respect for the private deck; discloses no connection to Zuora; gives a reusable 5-part structure and a clear "don't" | Old; anecdotal results; consultant byline. Pair with the public [Zuora deck](https://www.dock.us/revenue-archives-asset/zuora-sales-deck) |
| 3 | [Positioning & messaging teardown](https://newsletter.mkt1.co/p/positioning-and-messaging-teardown) | Emily Kramer (MKT1) + Anthony Pierri (Fletch) | Jun 2024 | Homepage teardown | 5/7 | Quotes live homepage copy, then separates analysis from recommendation; discloses investor and advisor conflicts up front | Only the Pocus teardown is free |
| 4 | [What I learned from tracking 443 SaaS pricing pages](https://www.growthunhinged.com/p/state-of-saas-pricing-changes-2024) | John Kotowski, Kyle Poyar, Rob Litterst | Oct 2024 | Pricing teardown with data | 5/7 | Observed changes with source and time window; named good and bad cases | Vendor data (PricingSaaS); part paywalled |
| 5 | [Rows' homepage test](https://marketingexamples.com/landing-page/rows) | Harry Dry, Marketing Examples | undated | Homepage before and after | 4/7 | Very skimmable; calibrates itself ("this will probably not work for you") | "Doubled conversions" is unsourced |
| 6 | [Positioning Your Startup is Vital](https://review.firstround.com/positioning-your-startup-is-vital-heres-how-to-do-it-right/) | Arielle Jackson, ex-Google PMM, First Round | 2015, updated Nov 2024 | Templates and examples | 4/7 | Usable artifacts: a positioning formula, a creative brief, messaging hierarchy; pushes giving things up | Mostly consumer examples |
| 7 | [Summary: April Dunford on positioning](https://www.lennysnewsletter.com/p/summary-april-dunford-on-product) | Lenny's Newsletter | Aug 2024 | Method summary | 3/7 | Short, free, gives the steps in order | Second-hand; thin examples |
| 8 | [Cockroach Labs open-sourced interview process](https://github.com/cockroachlabs/open-sourced-interview-process) | Cockroach Labs hiring team | 2019 | **Real PMM take-home prompts** | n/a | Shows what a B2B infrastructure company actually tests: three positioning points, a competitive matrix vs three rivals, and launch story lines | Prompts only; no model answer |
| 9 | [Sharebird: how would you handle this 2-page GTM assignment?](https://sharebird.com/h/product-marketing/q/earlier-this-year-i-had-an-interview-which-i-think-went-well-but-after-the-assignment-i-did-not-move-forward-to-the-next-round-i-would-like-to-how-you-would-handle-this-assignment-to-be-better-prepared-in-similar-situationshere-the-quest) | CMOs of Tableau and Iterable, Cisco's Head of PMM and others | undated | Hiring-manager guidance | 3/7 | Several senior judges agree: state the problem first, show the method, take a point of view, define success | Opinions only |
| 10 | [How to get hired to PostHog's marketing teams](https://posthog.com/blog/how-to-get-hired-marketing) | PostHog marketing | Jul 2026 | Hiring criteria | 3/7 | Current: shipped work beats strategy decks; "safe takes are worse than wrong ones"; many 7/10 outputs over one 10/10 | Recruiting post; no sample submission |
| 11 | [The definitive SaaS homepage framework](https://www.growthunhinged.com/p/how-to-write-a-saas-homepage) | Kyle Poyar + Anthony Pierri | Apr 2026 | Framework | 3/7 | Current; five questions a homepage must answer | Gated after the framework; consultant conflict of interest |
| 12 | [Dock Revenue Archives](https://www.dock.us/revenue-archives-asset/zuora-sales-deck) | Dock (vendor) | undated | Archive of real public decks | 3/7 | Primary material to study (Zuora, ClickUp, Canva) | Shallow commentary; vendor |

**What the best ones share:**

- They quote or cite public evidence. Raskin rebuilding the Zuora story only from public material is the model for a take-home.
- They make one named choice and say what it gives up.
- They disclose conflicts and admit when they changed course. None claims to know internal metrics or intent.

**Common weaknesses:**

- Opinion without evidence.
- Paywalls and staleness.
- Almost none state confidence or assumptions. Criterion 3 is missed most often, which is the easiest way for a candidate to stand out.

**Worked example (built in this research, anonymised and corrected).** A brief for a compliance software company's EMEA PMM role, from Q8:

> **Headline:** Your EMEA proof exists; it isn't on all the regulation pages yet.
>
> **Strength:** About a quarter of your public customer stories (32 of 117) are EMEA-based, including fintechs that credit you for fast DORA readiness. \[Observed, story pages, 7 Oct 2026\]
>
> **Observation:** Your NIS 2 page shows one testimonial, from a US audit firm. Your DORA page *does* use an EMEA fintech's quote. \[Observed, both pages, rendered 7 Oct 2026\]
>
> **Hypothesis (roughly even chance):** Adding the EMEA proof you already have to the NIS 2 page would lift demo requests from EU-regulated buyers. The innocent alternative is that the page gets little EMEA traffic. I'd test it with page-level conversion by region and an A/B proof block.
>
> **Asset:** a rewritten NIS 2 proof block using two existing EMEA stories, assuming the customers approve reuse.
>
> **Question:** Is that page part of the EMEA motion today, or mostly global SEO?

The first draft claimed the DORA page also lacked EMEA proof. That was wrong, and only a rendered re-check caught it. This is the clearest lesson in the set.

### Part 2: what makes work feel AI-generated vs the candidate's own thinking

**What the research says:**

| Finding | Evidence | Grade |
| --- | --- | --- |
| **People can't reliably tell by feel** | 6 experiments, N=4,600: 50–52% accuracy, no better with incentives or training. Cues people use (typos, first person, warmth, family references) mostly mislead, and AI can fake them. The valid cues were repetitiveness and nonsense ([Jakesch et al., PNAS 2023](https://arxiv.org/abs/2206.07271)). Untrained raters were at chance on GPT-3 text, reaching about 55% after training ([Clark et al. 2021](https://arxiv.org/abs/2107.00061)) | A |
| Exception: heavy AI users can tell | A majority of 5 frequent-LLM-user annotators misclassified 1 of 300 articles ([Russell et al. 2025](https://arxiv.org/abs/2501.15654), preprint) | B |
| **Detectors are unreliable and unfair** | OpenAI's own classifier caught 26% of AI text with 9% false positives, and was withdrawn in Jul 2023 "due to its low rate of accuracy" ([OpenAI](https://openai.com/index/new-ai-classifier-for-indicating-ai-written-text/)). 7 detectors flagged 61% of non-native English essays as AI vs about 5% of native ones ([Liang et al., Patterns 2023](https://arxiv.org/abs/2304.02819)). Paraphrasing cut one detector's accuracy from 70% to 5% ([Krishna et al. 2023](https://arxiv.org/abs/2303.13408)). 14 tools were "neither accurate nor reliable" ([Weber-Wulff et al. 2023](https://arxiv.org/abs/2306.15666)) | A |
| **Real signals exist at population level** | "Delves" appeared 28× more than expected in 2024 abstracts; "underscores" and "showcasing" also rose. At least 13.5% of 2024 abstracts were AI-processed ([Kobak et al., Science Advances 2025](https://arxiv.org/abs/2406.07016)). LLM text shows less stylistic variation than human text, especially for instruction-tuned models ([Reinhart et al., PNAS 2025](https://arxiv.org/abs/2410.16107)) | A |
| **AI makes ideas converge** | AI-assisted stories were rated better but were more similar to each other ([Doshi & Hauser, Science Advances 2024](https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=DOI:10.1126/sciadv.adn5290&resultType=core&format=json)). Teachers rated ChatGPT essays higher than students' essays ([Herbold et al. 2023](https://arxiv.org/abs/2304.14276)) | A |
| Em-dashes | Use rose from 4% to 20% of preprint discussion sections after ChatGPT, but rates vary hugely by model. The author calls it a population indicator, not a per-document test (preprints, 2026) | B |

**So "AI-sounding" doesn't mean "bad"**, since AI text often rates higher. The cost is **sameness**, and that's what hirers actually notice.

**Signals: supported vs folk belief:**

| Supported (weak for any single document) | Folk belief (unsupported or contradicted) |
| --- | --- |
| Excess style words: delve, underscore, showcase, intricate, meticulous, pivotal | "Typos mean human, perfect grammar means AI" (contradicted: errors were *more* common in human text) |
| Repetitiveness; low stylistic variation | "First person, contractions and personal anecdotes mean human" (shown to mislead, and easy to fake) |
| Polished, formulaic structure (cues expert detectors use) | "Lists of three" and "balanced, hedged conclusions" (no primary study found) |
| Several submissions in a batch converging on the same ideas | "I can always spot it" (untrained accuracy is about 50%) |
| Em-dash overuse, as a population trend | One em-dash or one "delve" as proof |

**What hirers say gives it away:**

| Signal | Count | Grade |
| --- | --- | --- |
| **Polished, but falls apart on one follow-up question or walk-through** | 6 independent hirers and recruiters | B |
| **Wrong or invented specifics:** the wrong company name, the wrong location, a hard-coded wrong URL | 4 | B |
| **Generic, interchangeable with every other submission** | 3, plus Zapier's policy ("not polished or generic AI output") | B |
| Unedited, no visible effort | 2 | C |
| Stylistic tells such as em-dashes or "I am writing to express" | Only in career-advice and vendor content; no verified hirer | Not supported |

**What convinces hirers it's the candidate's own thinking:**

| Signal | Count | Grade |
| --- | --- | --- |
| **Can defend it live:** explains trade-offs, adapts to new inputs ("defend one trade-off in a live discussion") | 5+ | B |
| **Shows the process:** what AI produced, what was rejected and why, assumptions, a decision log | 4 (incl. Zapier, Recall.ai, Klaviyo) | B |
| **Own judgment and voice:** a bold, specific point of view. PostHog: "safe takes are worse than wrong ones" | 3 | B |
| Concrete AI use with an outcome, not "I use AI" | 1 (VP PMM, Celigo) | C |

**Employer policies vary, so check before using AI** (primary pages, verified 7 Oct 2026):

| Company | Policy | Source |
| --- | --- | --- |
| Anthropic | Applications: "create your first draft yourself, then use Claude to refine it." Take-homes: "Complete these without Claude unless we indicate otherwise." | [Candidate AI guidance](https://www.anthropic.com/candidate-ai-guidance) |
| Zapier | Allowed: "Use AI as your collaborator, not your creator." Be ready to share "what AI contributed, what you kept, what you changed, and why." | [AI at Zapier](https://zapier.com/l/jobs/ai-at-zapier) |
| GitLab | Research with AI allowed, but "you must cite them and provide answers in your own words." | [AI interview process](https://about.gitlab.com/jobs/ai-interview-process/) |
| Klaviyo | Prep and polishing allowed. Disclosure required. Presenting AI work without attribution is banned. | [AI guidance](https://www.klaviyo.com/careers/ai-guidance) |
| Coder | Take-home: AI allowed if flagged, and honest use "will not be penalized". No AI in live interviews. | Ashby posting |
| Everlaw; BILL | AI is banned in assessments and live interviews; BILL warns of "potential disqualification" | Greenhouse postings |
| PostHog | Dropped take-homes for a paid "SuperDay" of real work | [Newsletter](https://posthog.com/newsletter) and [hiring post](https://posthog.com/blog/how-to-get-hired-marketing) |

- **Most postings say nothing.** Only 22 of 357 postings (6%, from 8 companies) give any guidance on candidate AI use. Meanwhile 35 postings (21 companies) *expect* AI fluency on the job, and 13 say the employer uses AI to screen candidates. **A** (sample)
- **Hiding AI use is a bigger risk than disclosing it.** Coder doesn't penalise honest use, and Klaviyo bans non-disclosure. One survey found about 20% of hiring managers would reject an AI-generated resume or cover letter (TopResume, n=600, vendor). Anthropic forbids AI on take-homes by default, so disclosure doesn't override a ban. **B**

### Where sources disagree

- **Ban vs require.** Amazon (reported second-hand), BILL, Everlaw and Anthropic ban AI on assessments by default. Canva requires it in technical interviews, and Coder, GitLab, Zapier and Recall.ai allow it with transparency. The policy must be checked per company.
- **Can hirers spot it?** PostHog says it's "still pretty good at spotting AI-generated stuff". Canva moved to transparency because covert use was hard to detect. Lab studies put untrained humans at chance. Expect hirers to be confident but often wrong, and possibly unfair to non-native writers.
- **Do stylistic tells matter?** Research supports them only across many documents. Hirers rarely cite them; they cite generic content and failure under questioning.

### Claims rejected

| Claim seen | Why it was dropped |
| --- | --- |
| "73% of hiring managers can spot AI-written CVs" | A recruiter survey of self-belief with no sample size disclosed. Experiments show people at chance. |
| Em-dashes, "delve" or lists of three as proof of AI | Population-level signals at best. Not valid for one document, and no hirer evidence. |
| AI detector scores as evidence | Low accuracy, easy to evade, and biased against non-native writers (see above). |
| Candidate-published PMM take-homes as public exemplars | None openly accessible was found. The one real case is paywalled and consumer-focused. |
| Amazon's and Shopify's candidate AI policies | Seen only in search snippets and second-hand reports. Shopify's memo concerns employees, not candidates. |

### Agent rules

1. **Check the target company's candidate AI policy first** (careers page, posting text, any assessment instructions). Apply it strictly. If assessments ban AI, the agent must not draft the take-home: it may only provide general preparation that the policy allows.
2. **The candidate owns the thesis.** Ask the candidate for their own point of view, and their reasoning, *before* drafting. Use the agent for research, evidence checks, critique and editing. Keep a short decision log: what AI contributed, what the candidate kept, changed or rejected, and why. That serves as the disclosure Zapier, GitLab and Klaviyo ask for.
3. **Optimise for checkable specificity, not for evading detection.**
   - Every claim carries a company-specific, dated observation (Q7).
   - Include at least one non-obvious, committed choice and what it gives up.
   - Remove generic framework filler.
   - Never try to disguise AI use or defeat detectors.
4. **Run a "sameness check".** Flag any section a competitor could paste in unchanged (generic benefits, standard frameworks, interchangeable bullets), and rewrite it with company-specific evidence or cut it.
5. **Prepare the live defence.** Generate the 5 hardest follow-up questions, e.g. "why this and not X?", "what would change your mind?", "what did you reject?". Rehearse the candidate's answers in their own words.
6. **Don't use or cite AI-detector scores** about anyone's work. Don't recommend stylistic "tells" as tests.
7. **When showing examples to the candidate,** use the vetted list above, and pair each with the criterion it teaches (sourcing: #2; structure and trade-offs: #1; disclosure: #3; real prompts: #8).

## Q12. Which outreach gets replies, which gets ignored, and is a public teardown of a target company a good idea?

**Short answer.** This knowledge base is written by an AI with no job searches of its own. The answer rests on field experiments, referral data and about 40 first-hand accounts from job seekers and hiring managers.

**Outreach that gets replies:**

- **Referrals from people who actually know you.** In one company's applicant data, referrals were 6% of applicants but 29% of hires.
- **Apply first, then a 2–4 sentence message** to the hiring manager or recruiter that names the role and gives one proof point with a number.
- **Specific, near-term questions** to moderately weak ties: second-degree contacts, ex-colleagues, community peers.

**Outreach that gets ignored:**

- "Pick your brain" or "just chat" asks
- "I'm available" or "interested in opportunities"
- asking strangers to refer you
- chasing across several channels

**On public teardowns:** posting one about a company you want to join is **low-risk but low-yield.** In a field study of 37 such posts, the target company responded in only 3 cases, all positively, with none defensive. The two documented job outcomes came from a constructive teardown **delivered to the company with an application**, not from the public post. So send it privately first. If you post publicly, lead with credit, keep it specific and frame it as hypotheses.

### Evidence base

- **Field experiments and labour data (A/B):**
  - LinkedIn randomised experiments on 20M+ members ([Rajkumar et al., Science 2022](https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=DOI%3A10.1126%2Fscience.abl4476&resultType=core&format=json))
  - referral data ([Brown, Setren & Topa](https://docs.iza.org/dp8175.pdf); [Burks et al., QJE 2015](http://www-2.rotman.utoronto.ca/facbios/file/HiringThroughReferrals.pdf); [Philadelphia Fed](https://www.philadelphiafed.org/the-economy/macroeconomics/how-do-job-referrals-impact-the-us-labor-market))
  - a cold-email audit of 6,548 professors ([Milkman et al. 2012](https://www.psychologicalscience.org/journals/psychological-science/0956797611434539/))
  - a LinkedIn connection audit of about 20,000 users ([Mill et al., QJE 2025](https://journalistsresource.org/economics/discrimination-linkedin-network-building/))
  - studies on underestimating others' willingness to help ([Bohns 2016](https://www.psychologicalscience.org/journals/current-directions/0963721415628011/); Flynn & Lake 2008)
  - face-to-face vs email requests ([Roghanizad & Bohns](https://uwaterloo.ca/management-science-engineering/news/face-face-request-34-times-more-successful-email))
  - a LinkedIn-training randomised trial ([Wheeler et al. 2022](https://www.aeaweb.org/doi/10.1257/app.20200025))
  - LinkedIn InMail data ([LinkedIn](https://www.linkedin.com/business/talent/blog/talent-strategy/these-inmails-get-best-response-rates))
  - employer social-media screening surveys (Harris Poll for CareerBuilder and Express; conflict of interest)
- **First-hand accounts (B/C).** About 40 job seekers, hiring managers and recruiters across LinkedIn, Reddit (r/askmanagers, r/womenintech, r/ProductMarketing), Hacker News, PostHog and a PMA job-search playbook. Most are cross-functional; PMM-specific accounts are thin.
- **Teardown field study (A for the sample).** 37 public LinkedIn and X posts critiquing a named company, Oct 2025–Oct 2026, with 114 comments and 15 replies checked for responses from the target company. Data is in the scratchpad (`q12_teardowns.csv`).

### Part 1: outreach

**Who to contact, in priority order:**

| Priority | Who | Why | Evidence |
| --- | --- | --- | --- |
| 1 | **Strong ties who can refer you**: ex-managers, close ex-colleagues, customers who know your work | A referral lands you in the applicant system with a boost: 6% of applicants became 21% of interviewees, 27% of offers and 29% of hires; referred candidates were also more likely to be offered after interviewing. Each strong tie is individually more useful than a weak one. | A/B ([Brown et al.](https://docs.iza.org/dp8175.pdf); Gee et al. 2017) |
| 2 | **Moderately weak ties**: second-degree contacts, past colleagues you rarely talk to, PMM community peers, alumni | Moderately weak ties produced the most job moves, especially in digital industries (inverted-U relationship). For high-skill jobs, business contacts are the main referral source. | A ([Rajkumar et al.](https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=DOI%3A10.1126%2Fscience.abl4476&resultType=core&format=json)); B ([Philadelphia Fed](https://www.philadelphiafed.org/the-economy/macroeconomics/how-do-job-referrals-impact-the-us-labor-market)) |
| 3 | **The hiring manager**, after you've applied | 9 of about 10 first-hand "apply, then message" accounts got a reply, screen, interview or hire. An Apple recruiter: "Order matters. Apply, then reach out." | B ([Rodriguez](https://www.linkedin.com/posts/julian-rodriguez-atx_linkedintips-jobsearch-recruiting-activity-7513319778585952256-DA0m); [r/womenintech](https://www.reddit.com/r/womenintech/comments/1r3trns/); [r/askmanagers](https://www.reddit.com/r/askmanagers/comments/1qtudcf/)) |
| 4 | **The recruiter**, for logistics and a fast screen | Applied-then-specific messages got interviews (2 of 2). Message-only intros mostly got nothing. Several recruiters prefer candidates use them rather than bypass them. | C |
| 5 | **The founder or CEO**, at small startups | Fishwife's CEO forwarded a short, number-backed DM to the hiring manager, after the candidate had applied, and the candidate was hired (Business Insider, via [summary](https://www.linkedin.com/posts/christinaallday_i-just-read-a-business-insider-story-about-activity-7491510115016192000-1qcY)). | C |

**What to say:**

| Gets replies | Gets ignored or backfires |
| --- | --- |
| **Apply first, then 2–4 sentences:** the role or job ID, why this company, one proof point with a number, an optional resume. One hiring manager hired after "a super tight four sentence message." | **"Do you have time to chat?" or "pick your brain".** One hiring manager got 30 "small bit of time" asks: "I have not replied to a single one." PostHog: messaging the HM to "just chat" "often actively works against you" ([post](https://posthog.com/blog/how-to-get-hired-marketing)). |
| **A specific question only this person can answer**, e.g. "How did you position X against Y at launch?" Asking for advice raises perceived competence ([Brooks et al.](http://www.hbs.edu/faculty/Publication%20Files/Advice%20Seeking_59ad2c42-54d6-4b32-8517-a99eeae0a45c.pdf)). | **Content-free messages**: "I'm available", "interested in opportunities". |
| **A concrete, near-term ask** when you do want time, e.g. "15 minutes Thursday or Friday?" In the professor experiment, the bias against women and minorities largely disappeared for same-day requests ([Milkman et al.](https://www.psychologicalscience.org/journals/psychological-science/0956797611434539/)). | **Cold referral asks to strangers.** "What I absolutely hate is someone reaching out asking me to refer them." Cold referrals "don't hold the same weight." |
| **Short.** InMails under 400 characters got 22% more replies; over 1,200 characters, 11% fewer. Individually written messages beat bulk sends by about 15% ([LinkedIn](https://www.linkedin.com/business/talent/blog/talent-strategy/these-inmails-get-best-response-rates)). | **Chasing**: repeat follow-ups, or DM plus email plus InMail to the same person. Hiring managers report removing candidates for it. |
| **Proof in context.** A PMM got multiple interviews by messaging hiring managers in the Product Marketing Alliance Slack after applying, then following up with a video resume. | **Generic or AI-sounding lines** ("Worth 15 minutes?"), and long autobiographies. |

**Benchmarks to plan around:**

| Metric | Figure | Grade |
| --- | --- | --- |
| Cold LinkedIn connection requests accepted | About 23–26% | A ([Mill et al.](https://journalistsresource.org/economics/discrimination-linkedin-network-building/)) |
| Accepted connections that answer a career-advice question | About 1 in 5, so roughly 5% end to end from a cold start | A |
| How much people underestimate others' willingness to help | About 48–50% | A ([Bohns](https://www.psychologicalscience.org/journals/current-directions/0963721415628011/)) |
| In-person vs email request success, for strangers | About 34× (over 70% vs about 2%), in one small study | B (Waterloo summary; details not independently opened) |
| Replies arriving within 24 hours / within a week | 65% / 90% (recruiter InMails) | C |
| Effect of active LinkedIn use on employment | +7 points in a randomised trial (South African youth; limited external validity) | A |

**Rules that follow:**

- Send more direct asks than feels comfortable; under-asking is the common error.
- Move asks to live settings where possible: meetups, conferences, community events.
- Put no links, or one trusted link, in a cold first message. Recipients treat links from strangers as suspicious.
- Send one follow-up after about 7 days that adds something new, then stop.

**Bias note:** cold connection acceptance was lower for Black male profiles (23% vs 26%), and email access was lower for women and minorities in the professor study. Candidates in under-represented groups should lean harder on warm introductions and specific, near-term asks. **A**

### Part 2: is a public teardown of a target company a good idea?

**Field study of 37 public teardown posts:**

| Dimension | Result |
| --- | --- |
| Who posts them | 27 consultants or agencies selling services, 7 employed marketers, 2 job seekers, 1 founder |
| Tone | 20 constructive with specifics or a rewrite; 9 praise or positive analysis; 8 harsh, mocking or scored ("sucks", "4.4/10") |
| Target company responded publicly | **3 of 37, all positive** (a company page, a founder thanking the author, a job interview). **0 defensive**, and 0 "that's intentional" corrections |
| Big brands torn down | Never replied (Notion, Clay, Anthropic, Salesforce, Cursor and others) |
| Engagement | Median 6 likes |
| Job outcomes | 2: both from a constructive teardown **sent with the application** or brought to the interview |
| Backlash found | None in the sample or in documented cases (absence of evidence, not proof) |

**Examples:**

- A job seeker tore down BlinkMoney's homepage and product, prioritised fixes, and attached it to the application: "I didn't expect a product teardown to help me get shortlisted." He was interviewed ([post](https://www.linkedin.com/posts/sahil-jain-7a374b199_blinkmoney-activity-7484599560082825216-E2sh)).
- A PMM between roles publishes free "positioning cold reads". The company page of one company she analysed commented "this is exactly what proof looks like", and she reports a founder shipped her recommendation within days ([post](https://www.linkedin.com/posts/ihelpbrandsgrow_callsect-positioning-analysis-activity-7508040662014074880-4p6V)).
- A teardown on X opened with praise and tagged the founder, who replied "Great breakdown… thanks for sharing this!" ([post](https://x.com/AveryChernin/status/2041340443439546768)).
- A harsh Notion homepage post ("Congrats, you built a generic slogan") got peer engagement, a pushback from another founder, and silence from Notion ([post](https://www.linkedin.com/posts/simon-schmitz-tx_why-notions-homepage-sucks-activity-7496551075899002880-i9LF)).

**Practitioner caution:** a positioning consultant avoids teardown posts entirely because outsiders can't see the ICP, constraints or trade-offs ([Doman-Pipe](https://www.linkedin.com/posts/jamesmdp_we-need-to-rethink-how-we-critique-messaging-activity-7381614464111939584-5fyp)). That is Q6's point: symptoms are visible, causes aren't. Employer surveys say hiring managers do check social profiles (70% in 2018 and 2022 Harris Polls), and "badmouthing" content hurts. Both surveys are commissioned by staffing firms. **C**

**Verdict:**

| Situation | Recommendation |
| --- | --- |
| You are applying, or about to apply, to that company | **Send it privately.** Attach it to the application or bring it to the interview (Q8 brief). That is where both documented job outcomes came from. |
| You want to post publicly anyway | Lead with what they do well, be specific, prioritise one or two fixes, frame them as hypotheses, and acknowledge what you can't see. Tag the founder only at a startup. Never score, mock or use "sucks" framing. Never claim intent or internal metrics (Q7). |
| You're building a public PMM portfolio | Teardowns of companies you're *not* targeting, or "what I'd learn from X" posts, show the craft without the cost-benefit question. Visible writing is itself a work sample for PMMs. |
| You're mid-process with the company | Don't post about them until the process ends. |

The last row is our inference, not tested.

### Where sources disagree

- **Message the hiring manager or not?** PostHog and many r/askmanagers hiring managers say no, or not to "chat". Other hiring managers move specific, applied-first messages to the top of the pile. Resolve it by applying first, being specific, and not asking for time.
- **How much is a referral worth?** One PMM hiring manager says to spend 80% of effort where you can get referred. A senior PMM got 12 of 13 processes from cold applications. Weak or cold referrals add little; only real ones count.
- **LinkedIn or email; attach a resume?** Accounts split. Both work if the message is short and follows an application.
- **Public teardowns.** Practitioners who use them for visibility vs consultants who avoid them. The data shows little downside but also little direct upside.

### Claims rejected

| Claim seen | Why it was dropped |
| --- | --- |
| "Referrals make you 50–100× more likely to be hired" | No primary source. The best data shows referred applicants are about 5× over-represented among hires vs applicants at one firm. |
| LinkedIn Premium makes you "2.7× more likely to be hired" | Vendor claim, with selection bias (motivated seekers buy Premium). |
| "Members who message recruiters are X× more likely to be hired" | No such LinkedIn statistic found. |
| "35% reply rate for job-seeker LinkedIn messages", and similar vendor figures | No method given. |
| A sponsored LinkedIn post about a same-day interview from a cold email | Paid post (FullEnrich). |
| "5–25 mutual connections" as the sweet spot | A research agent's reading of the LinkedIn study, not a figure from the paper. The paper supports only "moderately weak". |

### Agent rules

1. **Build the contact map per target company** in priority order: strong ties who can refer → moderately weak ties (second-degree, ex-colleagues, community peers, alumni) → hiring manager → recruiter → founder (startups only). Ask the candidate who they actually know before suggesting cold contacts.
2. **Sequence:**
   - **Referral:** ask a known contact for a referral, or apply.
   - **Message:** after applying, send one message to the hiring manager or recruiter.
   - **Advice questions:** send specific advice questions to peers, in parallel.
   - **Live:** prefer live settings (events, community calls) when available.
3. **Message templates:**
   - Under 400 characters on LinkedIn, or under 100 words by email.
   - Name the role or job ID.
   - One proof point with a number, and one specific question or a concrete near-term ask.
   - No links, or one trusted link.
   - Never "pick your brain", "just chat", "I'm available", or a cold referral ask to a stranger.
4. **Follow-up:** one follow-up after about 7 days that adds new value, then stop. Never contact the same person on several channels.
5. **Volume planning:** assume about 5% end-to-end replies from fully cold contacts, versus far higher from warm paths. Prioritise warm paths, and remind the candidate that people underestimate others' willingness to help.
6. **Teardowns:** default to private delivery with the application (Q8 brief). If the candidate wants to post publicly, enforce credit-first, hypothesis framing and no scoring or mocking. Block posts about companies the candidate is currently interviewing with.

## Q13. Where do laid-off experienced PMMs waste the most time, what should be done for them, and what must stay in their hands?

**Short answer.** The biggest time sinks:

1. **Scanning listings and sending low-effort applications.** This takes about two-thirds of search time, is the most stressful activity of the day, and is only weakly linked to offers.
2. **Unpaid multi-day take-homes and long interview loops** entered without first judging whether the role is worth it.
3. **Mis-targeting.** Applying outside your domain strength, while staying too narrow across adjacent titles.
4. **Rebuilding tailored materials from scratch** every time.
5. **Letting effort and morale decay.** Search time drops by about a third within 12 weeks, and callbacks fall about 45% by month 8.

**Delegate** the volume and admin work: discovery, ghost-job filtering, tracking, company research, drafts built from verified evidence, prep materials and deadline reminders.

**Keep in the candidate's hands:**

- relationships and referral asks
- the positioning story and point of view
- deciding which roles and take-homes are worth doing
- pressing submit
- every LinkedIn action
- interviews
- negotiation
- signing a severance release
- the truth of every claim

### Evidence base

- **Peer-reviewed and administrative research (A/B):**
  - time-diary data from 6,025 unemployed people ([Krueger & Mueller 2011](https://www.brookings.edu/wp-content/uploads/2011/03/2011a_bpea_krueger.pdf))
  - US time-use data ([Mukoyama et al.](https://www.newyorkfed.org/medialibrary/media/research/staff_reports/sr689.pdf))
  - application panels ([Faberman & Kudlyak](https://www.frbsf.org/wp-content/uploads/wp2016-13.pdf))
  - a meta-analysis of search behaviour and outcomes, 378 samples, N=165,933 ([van Hooft et al. 2021](https://carlsonschool-d8.prd.umn.edu/sites/carlsonschool.umn.edu/files/2021-06/VanHooftKammeyerMuellerWanbergKanferBasbug_JAP%202021.pdf))
  - a meta-analysis of job-search interventions, 47 studies ([Liu, Huang & Wang 2014](https://archive.news.ufl.edu/articles/2014/05/motivation-enhancement-key-for-success-in-job-training-programs-uf-study-says.html))
  - randomised trials of search advice ([Belot et al.](https://docs.iza.org/dp10068.pdf); [Altmann et al.](https://docs.iza.org/dp9040.pdf); JOBS II; an [Oregon planning trial](https://oes.gsa.gov/assets/abstracts/1705-Oregon-UI.pdf))
  - a duration-penalty audit study ([Kroft et al. 2013](https://www.nber.org/papers/w18387)) and an age-discrimination audit ([Neumark et al. 2019](https://www.nber.org/papers/w21669))
  - US unemployment-duration data ([BLS A-36, Sep 2026](https://www.bls.gov/web/empsit/cpseea36.htm))
  - unemployment and mental-health meta-analyses ([Paul & Moser 2009](https://cris.fau.de/publications/117729304); [Paul et al. 2023](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2023.1017358/pdf))
- **Automation evidence:**
  - platform terms ([LinkedIn](https://www.linkedin.com/legal/user-agreement), [Indeed](https://www.indeed.com/legal))
  - employer-side detection ([Workable](https://help.workable.com/hc/en-us/articles/35293126257815-Managing-AI-generated-and-automated-job-applications); [Greenhouse auto-reject](https://support.greenhouse.io/hc/en-us/articles/360000653472-Auto-reject))
  - field experiments on AI writing help ([Wiles et al.](https://www.nber.org/papers/w30886); [Galdin & Silbert 2025](https://arxiv.org/abs/2511.08785v1), preprint)
  - US severance-waiver rules ([EEOC](https://www.eeoc.gov/laws/guidance/qa-understanding-waivers-discrimination-claims-employee-severance-agreements))
- **First-hand accounts (B/C).** About 40 laid-off PMMs and hiring managers, mostly r/ProductMarketing in 2024–26, with 15 numeric search funnels. LinkedIn added almost nothing. Coach-reported cases are graded C.

### Where the time goes, and whether it pays

| Activity | Time and effort | Payoff | Verdict |
| --- | --- | --- | --- |
| **Reading listings and sending applications** | About two-thirds of search time. Average search was about 65–70 minutes a day (Krueger & Mueller) and 34 minutes a day in US time-use data | The activity rated **saddest and most stressful** of the day. Hours and choice of activity "do not bear a straightforward relationship" with offers. Search intensity correlates .14 with offers and **\~0 (.06) with job quality** (van Hooft) | **Biggest sink.** Automate discovery and filtering; keep applications targeted |
| **Low-effort mass applying** | One Sr PMM sent 308 applications and got a 3% interview rate (37% in 2021). Another sent 477 applications for 66 interviews and 2 offers | Applications per job roughly doubled from 2022 to 2025 (116→244, Greenhouse; vendor). Long searchers send *more* applications from the start, so volume is partly a symptom (Faberman & Kudlyak) | Diminishing returns. Use only in hot niches (one cyber PMM got about 20 first rounds in 45 days at 10 a day) |
| **Tailored, well-prepared applications** | More time per application | Search *quality* correlates .16 with offers and **.19 with job quality**, the only search behaviour linked to job quality (van Hooft; thin evidence). Tailored resumes converted 5.8% vs 3.7% (Huntr; vendor). One PMM sent 51 heavily customised applications and got 12 interviews and an offer | **Worth it.** Speed it up with drafts built from a reusable evidence bank |
| **Unpaid take-homes and long loops** | The most-cited sink among laid-off PMMs (11 accounts), e.g. "\~3 full days" on a GTM assessment, then a generic rejection. Ten accounts describe 7+ rounds or losing at the final stage with no feedback | Hiring managers say a seasoned PMM should need about 2 hours, and outputs aren't used. Candidates disagree | **Qualify before investing.** Cap effort, and decline when the role isn't a fit |
| **Applying outside domain strength** | Seven accounts, e.g. "didn't land a single interview outside of my area" | Hiring managers screen hard on domain (Q2) | Waste. But see the next row |
| **Too narrow across adjacent roles** | 55–60% of applications stay in the main occupation for months (Belot et al.) | Suggesting related occupations raised interviews **44%**, and **75%** for narrow searchers, in a randomised trial | **Broaden titles and adjacent families within your domain** (Q1/Q2), not across domains |
| **Networking and referrals** | About 9% of search time goes to contacting friends and relatives | The strongest lever in first-hand accounts (9 cite referrals). In the meta-analysis, informal search was *no stronger* than formal search (both .18 with interviews), which is in tension with the referral data in Q12 | Prioritise *real* referrals (Q12); don't count generic coffee chats as progress |
| **Courses, certificates, portfolio sites** | Two accounts saw no visible payoff | Not tested | Low priority unless closing a specific gap |

**Grades:** research rows are A/B. Account rows are B (several independent accounts) or C.

**Search funnels reported by PMMs, 2024–26** (self-reported, survivorship bias):

| Who | Months | Applications | Interviews | Offers | What landed it |
| --- | --- | --- | --- | --- | --- |
| PMM, 5 yrs PMM + 10 yrs sales | \~4 | 51 | 12 companies | 1 (+$20k) | Customised cover letter; mission and domain fit ([thread](https://www.reddit.com/r/ProductMarketing/comments/1ezhb2d/)) |
| Sr PMM, 7 yrs | \~10, ongoing | 308 | 9 (3%) | 0 | Did not tailor and sent no cover letters ([thread](https://www.reddit.com/r/ProductMarketing/comments/1dj8dbv/)) |
| PMM, Bay Area | \~6 | 477 | 66; 4 take-homes; 5 finals | 2 | Not stated ([thread](https://www.reddit.com/r/ProductMarketing/comments/1o5kwk0/)) |
| PMM | 3 | \~60 | 4 (3 via referral) | 0 | — ([thread](https://www.reddit.com/r/ProductMarketing/comments/1kuimfg/)) |
| Cyber PMM | 1.5 | \~10 a day | \~20 first rounds | multiple (+25%) | Volume in a hot niche |
| Sr PMM, cyber | 5 | — | 20+ | 0 | — ([thread](https://www.reddit.com/r/ProductMarketing/comments/1mxo8e9/)) |
| Head of PMM (coach-reported, C) | 2 | \~30 | \~70 across 20+ processes | 2 | Target list of AI-native companies; declined take-homes ([source](https://aatir.substack.com/p/how-to-land-a-pmm-job-in-todays-market)) |

### Timing: the first months matter most

- **Effort decays fast.** Within-person search time fell about 30 minutes a day over 12 weeks (Krueger & Mueller). **A**
- **Callbacks fall** about 45% between months 1 and 8 of unemployment, then level off ([Kroft et al.](https://www.nber.org/papers/w18387); tested on non-senior roles, so direction only). **A**
- **US duration (Sep 2026):**
  - Median weeks unemployed: 15.4 for ages 35–44, 14.6 for 45–54, 11.9 for 55–64.
  - About a third of each group has been unemployed 27+ weeks ([BLS A-36](https://www.bls.gov/web/empsit/cpseea36.htm)). **A**
- **Age discrimination:** robust against older women in audit studies, weaker for men once bias corrections are applied ([Neumark et al.](https://www.nber.org/papers/w21669); lower-skill roles). **A**

The implication: **front-load the highest-yield work** (real referrals, targeting, domain positioning, broadening adjacent titles) in the first 4–8 weeks. Have a plain, honest explanation of the gap ready before about month 6.

### What actually helps (interventions)

- **Skills plus motivation, together.** Across 47 studies, job-search programmes raised the odds of re-employment 2.67×. They worked **only when skill-building was combined with motivation**. Goal setting, social support, proactivity and self-presentation all mattered. The effect was largest for people 50+ ([Liu et al. 2014](https://archive.news.ufl.edu/articles/2014/05/motivation-enhancement-key-for-success-in-job-training-programs-uf-study-says.html); figures via the university summary). **A−**
- **Planning templates alone didn't help.** A randomised trial of required employment plans with "when and where" intentions plus reminder emails had **no effect** on employment (56.3% vs 54.9%) ([OES Oregon](https://oes.gsa.gov/assets/abstracts/1705-Oregon-UI.pdf)). **A−**
- **Skills plus setback preparation protects mental health.** A workshop combining both raised re-employment and income and cut depression at two years. Gains were largest for people at high risk of depression (JOBS II, 1,801 job losers; abstract-level). **A−**
- **Structure and social contact protect mental health in their own right.** 34% of unemployed people have psychological problems vs 16% of employed, and the effect is causal ([Paul & Moser](https://cris.fau.de/publications/117729304)). Lost time structure and social contact independently predict worse mental health ([Paul et al. 2023](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2023.1017358/pdf)). Peer job-search groups exist for PMMs (e.g. a PMM "Job Search Council" pod). **A**

### Delegate, assist, or keep

| Do it for them (automate) | Draft it, they decide (assist) | Theirs alone (human-only) |
| --- | --- | --- |
| **Discovery** from job-board APIs and feeds; deduplication; **ghost and stale posting filters** (live in the job-board feed, posted under 60 days ago, from Q7) | **Tailored resume bullets and cover notes** built from the candidate's own verified evidence bank, in their voice. Grammar-level help raised hires 8% in a 480,948-person field experiment ([Wiles et al.](https://www.nber.org/papers/w30886)); fully AI-generated customisation risks losing the signal ([Galdin & Silbert](https://arxiv.org/abs/2511.08785v1), preprint) | **Asking for referrals and nurturing relationships.** Every account says intros must come personally from a former boss or peer |
| **Fit screening** against domain, level and role family (Q1–Q3); suggesting adjacent titles (Belot) | **Company reads and briefs** (Q5–Q8), knockout-question answers pre-filled for the candidate to confirm | **The positioning story and point of view** (Q11) |
| **Tracking**: pipeline, follow-up reminders, interview logs | **Interview prep**: story bank, likely questions, mock practice, debrief notes | **Deciding which roles and take-homes are worth it** ("Saying no… saves time and energy") |
| **Deadline calendar**: offer deadlines, unemployment-insurance filings, **severance review windows** | **Take-home scaffolding and stress-testing**, where the employer's AI policy allows it (Q11) | **Pressing submit** on each application, at a targeted pace |
| **Weekly summary** of activity vs plan, and an energy check-in | **Salary benchmarks and negotiation scripts**; severance summaries ending "consult an attorney" | **Any action on LinkedIn**: messages, invites, applications. Automation is banned and accounts can be restricted |
|  |  | **Live interviews**, **negotiating and accepting offers**, **signing a release**, confirming every factual claim |

Why some items are human-only:

- **Platform rules.** LinkedIn bans "bots or other unauthorized automated methods" and can restrict accounts ([User Agreement](https://www.linkedin.com/legal/user-agreement)). Indeed prohibits automating Indeed Apply ([terms](https://www.indeed.com/legal)). Workable detects and lets employers filter AI-assisted and automated applications ([Workable](https://help.workable.com/hc/en-us/articles/35293126257815-Managing-AI-generated-and-automated-job-applications)). **A**
- **Severance.** US workers aged 40+ get **21 days** to consider a release (45 in a group layoff) and **7 days to revoke** after signing. The employer must advise in writing to consult an attorney, and in group layoffs must disclose the ages and titles of who was and wasn't selected ([EEOC](https://www.eeoc.gov/laws/guidance/qa-understanding-waivers-discrimination-claims-employee-severance-agreements)). **A**
- **Knockout questions** are the one truly automatic gate. Greenhouse auto-rejects on yes/no and select answers, not on resume keywords ([support](https://support.greenhouse.io/hc/en-us/articles/360000653472-Auto-reject)). Answers must be accurate, never "optimised". **A**
- **Honesty.** In vendor surveys, 28% of job seekers admit faking AI work samples and 41% of US seekers admit hidden-text "prompt injection" (Greenhouse 2025; vendor). LinkedIn bans misrepresenting qualifications. The agent must never invent or disguise anything. **B−/A**

### Where sources disagree

- **Volume vs targeting.** Some PMMs landed with about 30–50 targeted applications. Others ran 10 a day in a hot niche. Research says volume buys interviews but not job quality. Default to targeted; add volume only where the niche is hot.
- **Networking.** The meta-analysis finds informal search no stronger than formal. Referral studies (Q12) and first-hand accounts find real referrals decisive. Generic networking and actual referrals are different things.
- **Take-homes.** Candidates call them free labour; hiring managers say about 2 hours is enough. Cap the time and qualify the role first.
- **Cover letters.** One PMM calls them "the biggest thing you can control"; others say most go unread. Write a short, specific note (Q8), not a page.
- **Planning.** Some UK trials of planning nudges were positive; the US trial was null. Plans help only alongside skills, motivation and support.

### Claims rejected

| Claim seen | Why it was dropped |
| --- | --- |
| "75% of resumes are rejected by ATS" | Traced by secondary sources to a 2012 marketing claim by a defunct company with no published method. Recruiters report knockout questions, not keyword auto-rejection. |
| Auto-apply tools' success rates ("750 applications a day", interview multipliers) | Vendor claims only. Independent signals are poor (e.g. LazyApply 2.1/5 on Trustpilot). |
| LinkedIn's "11,000 applications per minute" | The original source wasn't opened. |
| "Negotiating raises pay about $5,000 a year" (Marks & Harold 2011) | Seen only in search snippets. The gender finding that stating pay is negotiable closes the gap (Leibbrandt & List) was also seen only via search, so it is graded B, not A. |
| Vendor "hiring managers can spot AI" percentages | Self-belief surveys, contradicted by experiments (Q11). |

### Agent rules

1. **Run the first 4–8 weeks as a sprint.**
   - Build the target list: domain strength plus adjacent titles.
   - Map real referrals (Q12).
   - Write the positioning story with the candidate.
   - Build an evidence bank of verified wins, metrics and artifacts that every draft reuses.
2. **Automate discovery and hygiene only:**
   - feeds and company job-board APIs, deduplication
   - stale-posting filters (Q7 recency)
   - fit scores by domain, level and family
   - pipeline tracking and reminders

   Never scrape LinkedIn or automate any LinkedIn or Indeed action. Never auto-submit.
3. **Gate every application and take-home with a fit-and-effort check** before the candidate invests: domain match, level match, the company's need signals (Q4), and expected hours. Recommend declining or capping the effort when fit is low. Track hours spent per opportunity.
4. **Draft, don't decide.** Draft tailored materials, knockout answers, outreach, prep, negotiation scripts and severance summaries. The candidate approves, edits and submits each one. Keep the AI-use log from Q11.
5. **Protect energy and structure.**
   - Set a weekly plan with goals.
   - Cap listing-browsing time. The agent does it instead.
   - Schedule peer or accountability contact.
   - Send a weekly review of what moved.
   - After setbacks, prompt a reset, in line with JOBS II-style setback preparation.
6. **Run the legal and admin calendar.** Flag severance review and revocation deadlines (21 or 45 days, then 7 days for those 40+), unemployment-insurance filing duties and offer deadlines. Always recommend an attorney for releases. Never advise signing.
7. **Re-target if the funnel stalls.** If interviews per 20 targeted applications fall below about 1 after 6 weeks, broaden adjacent titles or level before adding volume. *This threshold is our inference.*

## Part 3: Founder review notes (added 2026-10-20)

Manish reviewed the PMM engine's DRAFT items on 2026-10-20 (checklist at /admin/engines/review, D149) and asked for his notes to be added to this playbook. This part is not graded research. Each note is either a **founder ruling**, which overrides Part 1 where they conflict (D107: the KB wins conflicts unless Manish decides otherwise), or a **research request**, answered in the subsection below it with graded evidence in the same format as Part 1. Part 1 is left unchanged so the original evidence stays readable; each note names the Part 1 section it amends. The PDF export (pmm-knowledge-base-part-1.pdf) does not contain this part.

### R1. Visible PMM gaps: also read social media and product reviews (amends Q5, Q6)

**Founder ruling:** PMM symptoms should also be looked for on social media and in product reviews, not only in the company's own published assets.

How this fits Part 1:
- **Reviews:** Q5 already rates 1–3 star review text and tag counts as underrated (B), and star averages and volume as overrated (A/B). The ruling adds review text as a place to spot symptoms: for example, reviewers describing the product differently from the homepage, or praising a use case the site does not lead with. Star averages and review counts still never count as evidence (Q5, Q7).
- **Social media:** new. The company's own posts (company LinkedIn page, X, YouTube) can show the same symptoms as the website: a different ICP or value story per channel (the "inconsistent story across touchpoints" problem in Q6), positioning churn, or a launch that the website does not reflect. The source-filtering rule on social media (posts count only from a shown practitioner) applies to claims *about* the market, not to reading a company's own posts as an artifact. Executives' personal LinkedIn profiles are left out: the repo rules forbid LinkedIn profile scraping.
- Q6's rule still holds: report symptoms, never causes.

### R2. Funding round: a strong hiring signal, even with no PMM posting (amends Q4)

**Founder ruling:** a funding round should count as a strong hiring signal even when no PMM job is posted yet. Funding does not always go into product development, but it is likely to go into growing the business, which includes marketing the product well.

How this fits Part 1: this overrides Q4's "funding alone is weak" and its +1 weight. Part 1's evidence is kept on record so the trade-off is visible: in the backtest, 40% of posting companies vs 31% of non-posting companies had a round (lift 1.3, A sample), and only 23% of 474 funded startups showed any visible staffing signal (B−, vendor). Q4's 3–9 month window and the 12-month cut-off are unchanged unless Manish says otherwise. The new weight is set in the engine (signals.funding_round) and logged in DECISIONS.md.

### R3. Layoffs and hiring freezes: read why before scoring (amends Q4; research request)

**Founder note:** layoff news should be read to confirm why the layoff happened. Is the focus shifting from one place to another? Some layoffs remove roles that became redundant (for example support teams replaced by AI). Layoffs and hiring freezes signal slower growth, not that the company no longer needs PMM roles. More research is needed.

How this fits Part 1: Q4 scores any layoff or hiring freeze in the last 6 months at −3. The research below supports this. The proposed classification replaces the flat −3 once Manish approves it.

#### R3 research: what a layoff says about PMM need (2026-10-20)

**Short answer:** the research supports the founder's note. No source measures PMM hiring after a layoff, so Q4's flat −3 is not supported either way. What the evidence does show: many companies that cut staff are moving headcount to new areas rather than shrinking evenly (B); some laid-off staff are rehired (B); most hiring freezes are partial (B−). No 2024–2026 evidence shows marketing is cut first (the only data is from 2022–23, C). So: classify the layoff first, then score it. Default to neutral; negative only for broad cost cuts or distress; positive only for a pivot with confirmed open GTM or PMM roles or a launch.

**Findings:**

| # | Finding | Grade |
| --- | --- | --- |
| F1 | Companies that blamed layoffs on AI had grown AI roles about 11% and cut non-AI roles by more than 3% in the two years before, while peers held non-AI roles flat. Nearly half showed no consistent shift toward AI, so the stated reason can be cover ([Revelio Labs](https://www.reveliolabs.com/news/ai-and-work/is-ai-just-a-scapegoat-for-layoffs), Aug 2026; vendor, cohort size not published). | B |
| F2 | US announced cuts in 2026 through August, by stated reason: AI 116,175; market/economic 105,335; closing 91,373; restructuring 73,649; cost-cutting 35,873; acquisition/merger 16,254. Technology led both cuts (155,126) and announced hiring plans (19,751): the same sector cuts and hires, and the stated reason is public ([Challenger, Aug 2026](https://www.challengergray.com/wp-content/uploads/2026/09/Challenger-Report-August-2026.pdf)). | A (counts) |
| F3 | About 5.3% of laid-off staff are rehired by the same company, on average just under 6 months later; managers 68% more often than individual contributors ([Visier](https://www.visier.com/blog/true-cost-layoff-boomerangs/), 2.4M employees at 142 enterprises, Feb 2026; vendor with method). | B |
| F4 | Former employees were 3.4% of US new hires at the end of 2025, up from 3.1% in 2023; not split by function ([Revelio Labs](https://www.reveliolabs.com/blog/boomerang-hiring-business-insider), Sep 2026). | B |
| F5 | Of 600 US HR staff (Aug 2025), 66.7% had a hiring freeze: 22.1% froze all roles, 44.6% only some departments or roles ([Careerminds](https://careerminds.com/blog/career-frameworks-report)). No data shows revenue or GTM roles are exempt. | B− |
| F6 | Whatfix cut about 6% of staff (about 4% in GTM) to align GTM with its AI-first products (Dec 2025); Salesforce cut 1,000+ roles while hiring sales staff for Agentforce (Feb 2025). In both, GTM was restructured, not removed ([Outlook Business](https://www.outlookbusiness.com/amp/story/news/warburg-pincus-backed-whatfix-lays-off-6-employees-after-ai-adoption-hits-growth); [SalesforceBen](https://www.salesforceben.com/salesforce-lays-off-over-1000-workers-to-make-room-for-ai-focused-roles/)). | C (single cases) |
| F7 | In 1,157 LinkedIn profiles laid off Nov 2022–Jan 2023, marketing was 7.1%, HR and recruiting 27.8%, software engineers 22.1% ([365 Data Science](https://365datascience.com/trending/who-was-affected-by-the-2022-2023-tech-layoffs/); convenience sample; older than 24 months, flagged). | C |
| F8 | California WARN notices list job titles in detail for some companies (Meta) and only business units for others (Salesforce); individual contributors were hit harder than managers ([WARNTracker](https://www.warntracker.com/blog/by-role-and-level); 2022–23, flagged). | C |
| F9 | 30.7% of PMA survey respondents reported more investment in PMM ([PMA State of PMM 2025](https://www.productmarketingalliance.com/state-of-product-marketing-report-2025/); sample size not disclosed). | C |

**Proposed classification (not yet adopted in the engine):**

| Type | How to detect it from public sources | Effect on PMM-need score | Grade |
| --- | --- | --- | --- |
| **Broad cost cut** (across the board, 10%+, "efficiency", guidance cut) | CEO memo, 8-K item 2.05, earnings call, Challenger reason "cost-cutting" or "market/economic", cuts across many functions | Negative | B (F2); the link to PMM need is inferred (C) |
| **Targeted removal of one non-marketing function** (support, ops or recruiting replaced by AI) | Memo or press names the team; WARN titles; posts from that team | Neutral | C (F1, F6) |
| **Strategic pivot or reallocation** (new AI line, upmarket move, new segment) | Memo says "refocus" or "invest in X"; a new launch; open roles in the new area | Positive, only with a dated launch, repositioning or open GTM/PMM role | C (F1, F6) |
| **Post-acquisition consolidation** | A deal closed in the last 12 months; duplicate teams cut | Neutral to slightly negative; positive only with an announced rebrand or combined launch | C |
| **Distress** (closing, bankruptcy, down round, repeated cuts) | Closing or bankruptcy news; 2+ layoff events in 12 months | Strongly negative | B (F2 categories); the threshold is C |
| **Partial hiring freeze** | The freeze's stated scope; whether job postings continue | Neutral if marketing or GTM postings stay open; negative if all postings stop | B− (F5) |
| **Reason unknown** | No memo, filing or press names the reason or the teams | Slightly negative, not −3 | C |

**Claims rejected:**

| Claim seen | Why it was dropped |
| --- | --- |
| "Revenue and GTM roles are usually exempt from freezes" | Only in uncited HR glossaries. |
| Salesforce "support cut from 9,000 to 5,000, hiring 3,000 to 5,000 salespeople" | The source page could not be opened. |
| Gartner CMO Spend Survey labour-cut figures; Axios "almost half of HR in tech laid off" | The pages could not be opened. |
| "27% of marketing departments hit" (Chief Marketer) | 2023, no sample published. |

**Proposed agent rules (not yet adopted in the engine):**
1. Never score a layoff before naming its type, and cite where the reason came from (memo, 8-K, earnings call, press, WARN), with source_url and observed_at.
2. If neither the reason nor the teams cut can be found, mark it "unclassified" and score it slightly negative, not −3.
3. A layoff limited to support, ops or recruiting is neutral for PMM need.
4. A pivot scores positive only with a dated launch, repositioning or open GTM/PMM role.
5. Two or more layoff events in 12 months, a closing or a guidance cut is strongly negative, whatever the stated reason.
6. Score a hiring freeze by checking live postings: marketing or GTM roles still posted means neutral.
7. Show the user the layoff type and its evidence, never only the number.

**Gap:** no source measures PMM hiring after a layoff, by function. Closing it would need function-level data (Revelio, LinkedIn) or our own backtest of companies with layoffs against their later PMM postings.

**Sources opened (accessed 2026-10-20):** Revelio Labs, AI layoffs (2026-08-25) and boomerang hiring (2026-09-29); Challenger Report, August 2026; Visier, layoff boomerangs (2026-02-11); Careerminds, career frameworks report (survey Aug 2025); Outlook Business, Whatfix (2025-12-09); SalesforceBen (2025-02-04); 365 Data Science (data 2023); WARNTracker (data 2022–23); PMA State of PMM 2025; SaaStr on ICONIQ 2025 GTM (nothing usable); Chief Marketer (2023-03-31). Gartner, Axios and TechRepublic pages could not be opened. Research run by a Claude Code subagent; URLs as reported by it, not re-opened by the main session.

### R4. Recruiters: find specialist recruiters and rank them separately (amends Q12)

**Founder ruling:** some recruiters specialise in tech, marketing or product hiring. Identify them separately from general recruiters and rank them higher, or highlight them.

How this fits Part 1: Q12 places "the recruiter" fourth, for logistics and a fast screen (C), with one recruiter row at every stage. The ruling splits that row: a recruiter whose title or profile shows a marketing, product or GTM focus (for example "Technical Recruiter, Marketing" or "GTM Talent Partner") ranks above a general recruiter. Q12's order (referral, weak ties, hiring manager after applying) is unchanged. Agency recruiters are not covered by this ruling.

### R5. Cold-email hooks: learn from outreach agencies (amends Q12; research request)

**Founder note:** include the cold-email hooks that work best, from guides and tutorials published by outreach agencies. They are written for sales, not job applications, but many lessons transfer. For example, a "meme hook" is said to work well when writing to marketing firms.

How this fits Part 1: Q12's message rules come from job-seeker and hirer accounts and platform data. Sales cold email is a proxy for job-seeker outreach, and it is marked as such below.

#### R5 research: cold-email hooks (2026-10-20)

**Short answer:** the hook with the best support is the one the engine already uses: open on one specific, dated observation about the company. Personalised openers roughly doubled reply rates in two large vendor datasets. Short subject lines (2–6 words, no numbers) and a low-friction "interest" ask also have data behind them. The meme hook has no supporting data: one matched test found no reply gain and fewer meetings, and no source measured memes sent to marketers or senior hiring managers. **Every source below studies sellers emailing buyers and sells email tooling. All of it is proxy evidence for job-seeker outreach, graded B at most.** Open rates are weak evidence because of Apple Mail privacy.

**Hooks:**

| Hook | What it is | Example (PMM to a VP Marketing) | Evidence | Grade |
| --- | --- | --- | --- | --- |
| **Observation / trigger** | Opens on one specific, dated, public event at the company | "Saw the Oct 9 move to usage-based pricing. Re: Sr PMM (JR-4412): I repackaged pricing at Acme and lifted expansion 18%. Who owns the migration story for existing customers?" | Two personalised elements: 5.6% vs 3.6% replies ([Hunter](https://hunter.io/the-state-of-cold-email), 31M emails, 2025). Personalised 7% vs 3% ([Belkins](https://belkins.io/blog/b2b-cold-email-subject-line-statistics), 5.5M emails, 2024). Marketers reply to specific campaign observations ([Lavender](https://www.lavender.ai/blog/benchmark-learnings-emailing-marketing), 2026). | B (proxy) |
| **Problem in their words** | Names one likely problem, without a pitch | "Three new ICP pages in a quarter usually means sales is asking which one to lead with." | Pitching early cut replies by up to 57%; use the prospect's language ([Gong Labs](https://www.gong.io/resources/labs/does-cold-email-even-work-any-more-heres-what-the-data-says/), 28M+ emails, Jul 2025). No clean data on problem-only openers. | C (proxy) |
| **Poke the bear** | A neutral question that surfaces a gap they may not have noticed | "How are you deciding which of the three segments gets the Q1 launch budget?" | Josh Braun's method ([11x summary](https://www.11x.ai/guides/josh-braun-cold-outreach-method), Aug 2026). No data. | C (proxy) |
| **Credential (social proof)** | One result with a number, early | "Built the battlecards that moved win rate against a top rival from 31% to 44%." | Recommended by Gong, which also warns against pitching early. No isolated test. | C (proxy) |
| **Interest ask** | Asks whether they are interested, not for a meeting | "Want the one-page version of the migration plan?" | The interest ask led for cold emails, measured by meetings booked within 10 days ([Gong Labs](https://www.gong.io/resources/labs/this-surprising-cold-email-cta-will-help-you-book-a-lot-more-meetings/), 304,174 emails). Published May 2020: older than 24 months, flagged. | B (proxy, old) |
| **Short subject line** | 2–6 words that read like an internal email | "pricing migration story" | 2–4 words best (Belkins, 5.5M); 5–6 words best (Hunter). Question subject lines had the most opens (Belkins). Numbers or salesy words in the subject lowered opens (Gong; method not shown). | B (proxy) |
| **Permission opener** | "Mind if I ask…" | "Mind if I share one idea on the launch?" | Cold calls only: no difference from other openers ([Gong Labs](https://www.gong.io/resources/labs/the-best-and-worst-cold-call-openers-backed-by-data-from-300m-calls/), 300M+ calls, Jul 2024). No email data. | C (proxy) |

**The meme / GIF / image hook:**
- In one matched test, the meme version got 5.39% replies vs 5.32% without, and booked fewer meetings (0.625% vs 0.718%). No sample size was given ([AiSDR](https://aisdr.com/blog/ai-memes-cold-email-test/), Jul 2026). **C**
- Images, attachments and emojis had no meaningful effect on replies (Hunter, 31M emails, 2025). **B**
- No source measured memes sent to marketers or to senior hiring managers. The "meme hook works with marketing firms" example stays an anecdote.
- Risks: rich media is said to lower inbox placement ([Smartlead](https://www.smartlead.ai/blog/do-images-send-your-emails-to-spam), no sample: not verified). Two vendors advise against humour or memes with senior buyers (opinion).
- **Verdict:** not in the first email. At most, an optional touch the user turns on, late in a sequence, for companies with a clearly playful brand voice. Default off.

**Where this agrees or conflicts with Part 1 and the engine:**
- **Agrees:** the opening on a dated, observed signal (Q7, Q12, engine email check 5); the 25–50 word target under the 100-word cap (20–39 words did best in Hunter's 34M emails, 2022–24, but the gap to 60–99 words was small); no tracking (tracked emails got 4.4% vs 7.4% replies, Hunter); few contacts per company (1–2 contacts did better than 3+, 5.1% vs 3.5%, Hunter; D119 already sets the number).
- **Conflicts with Q12:** Q12 recommends "a concrete, near-term ask" such as "15 minutes Thursday or Friday?", backed by the Milkman field experiment (A). The sales data favours an interest ask over a meeting ask. These are different audiences: Q12 measures people asking strangers for help, the sales data measures buyers. Not decided; listed for Manish.
- **Banned phrases:** Braun's "Would it be worth a quick look?" is close to the banned "worth 15 minutes?". Keep the ban; the interest-ask idea is adapted as an offer of the brief ("Want the one-pager?").
- **Numbers:** keep the proof point with a number in the body; never put numbers in the subject.
- **Attachments:** the engine's note carries one link to the brief, not an attachment. Whether an attachment hurts deliverability on a first cold email is not verified.

**Claims rejected:**

| Claim seen | Why it was dropped |
| --- | --- |
| "Timeline hooks 10.01% vs problem hooks 4.39%" (Instantly, Digital Bloom) | No sample or method, and the sources cite each other. |
| "Company-news openers tripled exec replies" (credited to Gong) | The original could not be found. |
| "One image lifts replies almost 20%" and "no deliverability difference" (lemlist) | No sample or method disclosed. |
| "GIFs cut opens 16%" (Reply.io) | The page could not be opened. |
| "Rich media cuts inbox placement 18%" (Smartlead) | No sample. Kept only as a risk to check. |

**Proposed agent rules (proxy evidence; not yet adopted in the engine):**
1. Open with one dated, sourced observation about the company. Never open with a generic pain point.
2. Name one likely problem in the company's own language; give the proof point before anything about yourself.
3. Subject line: 2–6 words, no numbers, no hype; a short question is fine.
4. Plain text only in the first email: no images, GIFs, memes or emojis. Humour only if the user turns it on, and never in the first message.
5. Keep the 25–50 word target and the 100-word cap.
6. Label these rules "proxy evidence (sales email)" until reply data from our own users replaces them.

**Sources opened (accessed 2026-10-20):** Lavender, [cold email benchmark report](https://www.lavender.ai/blog/the-cold-email-benchmark-report) (2026-03-30) and [emailing marketing](https://www.lavender.ai/blog/benchmark-learnings-emailing-marketing) (2026-03-10); Gong Labs, [interest CTA](https://www.gong.io/resources/labs/this-surprising-cold-email-cta-will-help-you-book-a-lot-more-meetings/) (2020-05-27), [does cold email work](https://www.gong.io/resources/labs/does-cold-email-even-work-any-more-heres-what-the-data-says/) (2025-07-24), [cold call openers](https://www.gong.io/resources/labs/the-best-and-worst-cold-call-openers-backed-by-data-from-300m-calls/) (2024-07-24); Hunter, [state of cold email](https://hunter.io/the-state-of-cold-email) (2026) and [word count](https://hunter.io/blog/cold-email-word-count) (data 2022–24); [Belkins subject lines](https://belkins.io/blog/b2b-cold-email-subject-line-statistics) (2025-08-06); [Instantly greeting benchmarks](https://instantly.ai/blog/email-greeting-benchmarks-2026-industry-standards-for-reply-rates-open-rates/) (2026-03-30); [Digital Bloom](https://thedigitalbloom.com/learn/cold-outbound-reply-rate-benchmarks/); [AiSDR meme test](https://aisdr.com/blog/ai-memes-cold-email-test/) (2026-07-28); [lemlist images](https://www.lemlist.com/blog/images-cold-email-deliverability) (2025-11-27); [Smartlead images](https://www.smartlead.ai/blog/do-images-send-your-emails-to-spam) (2026-09-30); [Zeliq](https://www.zeliq.com/blog/funny-follow-up-email) (2026-05-06); [11x on Josh Braun](https://www.11x.ai/guides/josh-braun-cold-outreach-method) (2026-08-12). Gong's 85M-email guide is gated and was not read. Research run by a Claude Code subagent; URLs as reported by it, not re-opened by the main session.

### R6. Read the company's assets and its ad copy (amends Q5, Q6; added 2026-10-28)

**Founder ruling:** the company's published assets and its ad copy are both read when looking for the positioning point. Neither is dropped. Ad copy is collected through Apify.

How this fits Part 1:
- **Assets:** datasheets, one-pagers, solution briefs, webinars, ebooks, launch and announcement posts, and public battlecards or comparison pages. They show the message the company gives sales and late-stage buyers. Q5's layer 1 ("what the company says about itself") covered only the pricing page and homepage. Assets are read as artifacts: what an asset says is Observed (one first-hand, dated source is enough to describe it, Q7). Comparing assets with the homepage and job descriptions is Q6's "inconsistent story across touchpoints" symptom, and an asset that claims a segment with no matching case study is the "gap between claims and proof" symptom.
- **Ad copy:** the company's ads in the LinkedIn, Google and Meta ad libraries, read through Apify actors. Q5 rated ad libraries "unproven" (C) because they were blocked to direct requests; the Q10 update found them reachable through Apify, showing offers, messages and landing pages but only impression bands and no spend. So what an ad says is Observed. Its reach, spend and results are never stated: impression bands are direction only, and keyword searches can return similarly named brands, so match the advertiser to the company's domain. Ads show the message the company pays to push, often the sharpest statement of its current positioning; comparing ads with the homepage shows positioning drift and too many audiences (Q6).
- Q6's rule still holds: report symptoms, never causes.

### R7. Read inputs the Courageous Careers guide adds (amends Q5; added 2026-10-28)

**Founder ruling:** where the knowledge base and the Courageous Careers PMM guide (Yi Lin Pei, 2026; docs/research/pmm-courageous-careers-guide.md, grade C) cover the same step, the inputs to read are the union of both; how to judge them follows this knowledge base (Q7 evidence bar, Q6 symptoms not causes, Q5 what to ignore). Where they truly conflict, this knowledge base wins (D107). Besides R6, the guide adds three inputs:
- **Product and feature pages, and docs** (guide p.17 "key products and features"). Q6 already uses them ("Homepage, Product page"; claims "not reflected in docs, changelog or product") but Q5's read order left them out. They are now read after the homepage.
- **Team size** (guide p.14 "the size of the team"). Only from the company's own pages, filings (the 10-K employee count) or press, labelled with its source and date. Never LinkedIn headcount as a fact (Q5: directional only), and never personal profiles.
- **Industry and category trends** (guide p.17). Only as dated context for why now (a regulation deadline, a category shift), from a named and dated source. Never as a fact about the company itself.

The guide's other inputs for shared steps (customers, competition, voice of the customer, filings, past launches, investors, news) are already covered in Q5 with more detail, so they add nothing new.

### R8. Read what the company's people say in public (amends Q5, Q6; added 2026-10-28)

**Founder ruling:** read the public LinkedIn profiles and recent posts of the people at the target company who shape the role: the function leader (head of product marketing, marketing or growth), the PMM or demand gen team, founders, product leaders, the hiring manager and recruiters. Usually 2 to 15 people, depending on the company's size and how big the team is. Leaders often talk publicly about the problems they are working on, partly to gather answers from peers, and this is often more current than the company's press releases. It also shows how each person thinks and what they value, which shapes outreach. Supersedes the "never personal LinkedIn profiles" part of R1 (D190).

How this fits Part 1:
- What a person posts is Observed as a fact about what that person said, with the post URL and date. It is not a fact about the company. Turning several leaders' posts into a company problem is an Inference and needs Q7's bar (2+ source types), for example a leader's post plus a job description or a review theme.
- A person's post never supports a claim about internal metrics, intent, loss reasons, budget or org (Q7). Quote what they said; do not report what they did not say.
- Q6's rule still holds: report symptoms, never causes.

