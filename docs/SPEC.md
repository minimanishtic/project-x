# SPEC: Targeted Job Search Agent V1

Version 0.4 (2026-10-04: Phase A audit edits applied, see DECISIONS D13 onward). Owner: Manish Dwivedi, Minimanishtic Labs.
Working product name: "Project X", held in one config value (`PRODUCT_NAME` in `packages/core/src/config.ts`). Brand name and domain pending (D7). Use the package scope `@app/*` and the word "product" everywhere else. Deploy targets until D7: localhost and the Vercel staging URL, no custom domain.

Evidence tags used below: `[R#]` primary source, `[3P-#]` third-party source, `[unverified]`, `[inference]`, `[target]`, `[DEFAULT]` (recommended option, approved for build, revisable). Full sources in section 20. Anything tagged `[unverified]` must be checked against current docs before code depends on it.

---

## 1. Product summary

A human-in-the-loop job search agent for mid-senior professionals. Low volume, high intent. Launch segment (D93, narrowed by D143): product marketing / demand gen in US B2B SaaS; business development / partnerships follows after early product-market fit. Direction lives in docs/BRIEF.md.

For each user, every billing cycle:
1. A **function engine** (launch: product marketing / demand gen in US B2B SaaS (D143; business development / partnerships later), built from expert answers and cited research (D93, D96); product management and B2C BD/category engines stay draft and hidden; Sales, Project Management, HR later) shortlists 15 best-fit companies using hiring signals and practitioner-defined fit rules.
2. The system researches each approved company, finds 3 problem statements where the user's experience fits, and writes an **assignment** (proof of work) whose length is set per engine: PMM, an 800 to 1,000 word brief plus a note of 100 words or less; product and BD, one page (D113, D118).
3. It matches open roles, tailors the CV per selected role (fact-locked), finds up to 2 stakeholders per company (D119), and drafts personalised outreach plus 2 follow-ups.
4. The user approves at 5 gates. Nothing is sent without approval. 80 to 85% of the work is automated; approvals and preferences stay manual [founder input].

**Wedge:** function-specific targeting engines built from senior practitioner playbooks [founder input].
**Promise:** stand out. No placement or interview guarantee (written into Terms) [founder input].
**Proof metric:** effort the user controls on every user's dashboard: companies researched, briefs approved, emails sent; replies as a plain count (D166). Reply rate is an internal metric on the admin page only. Benchmark for us: about 7.5% average reply on headhunting outreach [R14].
**Price:** $99/month, 15 companies per cycle, cancel anytime (D6).

---

## 2. Goals and service levels

| Goal | Definition |
|---|---|
| Business | 10 paying users at $99/month |
| System | 100 users running campaigns at the same time without breaking |

"Without breaking" means:

| SLO | Target |
|---|---|
| Durability | Zero silently lost runs. Every failed step visible to user and admin within 5 minutes [target] |
| Shortlist latency | First 15-company shortlist within 2 hours of onboarding [target] |
| Stage latency | Research, problems and assignment drafts within 6 hours of Gate 2 approval [target] |
| Isolation | One user's backlog never delays another user's gate resume by more than 10 minutes [target] |
| Cost | Variable cost under $30 per user per cycle; campaign pauses at 100% of budget, hard stop at 150% [target] |
| Platform safety | No lockout from Google OAuth caps, email reputation damage or data-vendor account loss |

---

## 3. Scope

**Markets (D13, revised by D99):** US only for the segment test: candidates targeting US B2B SaaS jobs. India paths (IN market, Naukri listings, India send windows) stay in the code, hidden. Originally (D13): candidates targeting jobs in the US and India. Users can sign up from any country; there is no location limit (D210, which supersedes D13's hold on UK and EU users). Everyone is billed in USD. Geography is stored per user (`profiles.target_markets`) and per company (`companies.hq_country`, `companies.markets`) so a new market is configuration, not code.

**In V1:** onboarding and CV parsing; preferences; function-engine shortlisting with signals; cited company research; problem statements; proof-of-work assignments (length per engine); open-role matching; fact-locked CV tailoring (PDF and DOCX); stakeholder identification and enrichment; outreach drafting; approved sending from the user's own Gmail (send-only scope); reply capture; follow-ups with pre-confirmation; Stripe billing; usage caps; admin console; concierge mode (section 4.3).

**Not in V1:** ATS auto-submit; any send without approval; LinkedIn DM or connection automation; LinkedIn job listings (ATS feeds instead; LinkedIn company pages, company ads and people's public profiles and posts are allowed, D190); Outlook mailboxes; mobile app; team accounts; non-English content; interview prep; salary negotiation; inbox reading (no `gmail.readonly`); open tracking.

---

## 4. User flow and gates

### 4.1 Stages

| # | Stage | Automated | Human |
|---|---|---|---|
| 0 | Onboarding | Parse CV (PDF/DOCX) into a structured profile (free, no subscription needed) | **Gate 1:** confirm profile, function, preferences (target markets, geography, seniority, company stage, industries in/out, remote, salary floor). Then **pay**: an active subscription is required before shortlisting starts (D18) |
| 1 | Company selection | Engine shortlists 15 companies with fit score breakdown, top 3 signals, one-line "why you", and a role check with no AI calls: "Open role" or "No role yet" per company (D164) | **Gate 2:** approve or reject each; rejection reasons update preferences |
| 2 | Research | Cited brief; 3 problem statements mapped to the user's past wins | none |
| 3 | Assignment | Proof of work on the chosen problem; length per engine (PMM brief 800 to 1,000 words plus a note; product and BD one page) | **Gate 3:** pick problem, edit, approve |
| 4 | Roles | Match open roles at approved companies from public ATS feeds first, then careers page, then Apify fallback (D14). Scoring and CV tailoring stay here; the first role check runs at stage 1 (D164) | none |
| 5 | CV | Tailored CV per selected role | **Gate 4:** select roles, approve CV; user applies on the ATS manually |
| 6 | Stakeholders | Up to 2 contacts per company at a time, never 3 or more (hard cap 30 per cycle; D119; PMM: the hiring manager plus the recruiter), verified emails only. If none is available after collision control, the company is marked `no_contact_available` and the user is offered a replacement company that does not count toward the 15 (D20) | removable at Gate 5; accept or decline replacement |
| 7 | Outreach | Email plus 2 follow-ups per contact; the first email links to the assignment (D158) | **Gate 5:** approve, edit or skip each email |
| 8 | Send and track | Spaced sends from the user's Gmail; reply capture; follow-ups only after "no reply yet" confirmation; application status per role (applied, interviewing, offer, not_pursuing, rejected) (D29) | preference updates anytime; update application status |

Gates 1 and 2 belong to the campaign. Gates 3, 4 and 5 belong to one `user_company` each (D16).

### 4.2 Gate timing [DEFAULT]

| Event | Behaviour |
|---|---|
| Gate ready | Gates 1 and 2: one email each. Gates 3 to 5: no email; listed in the review queue on /app, oldest first (D165) |
| Gate waiting 24h | One reminder email per user listing every step waiting more than 24 hours; each step reminded once; at most one a day (D165) |
| Daily | One digest per user (steps waiting, sends without an outcome, follow-ups due) |
| Gate waiting | No time limit (D145): the step stays open while the subscription is active; nothing moves ahead or is sent without the user's approval, and nothing is assumed approved. Approving Gates 2 to 5 needs an active subscription |
| Signal older than 30 days at send time | Draft flagged for refresh before approval |

### 4.3 Concierge mode (opt-in per user; off by default since D144)

- For a user set to concierge, the founder (admin) reviews and can edit every assignment, CV and email before the user sees it (admin override queue). New users are not set to concierge (D144): drafts go straight to them.
- Before automated sending ships (BUILD_PLAN Phase 4), outreach is **copy-to-send**: the user copies the approved email (which already carries the brief link, D158) and sends from their own mail client, then marks it sent.
- Concierge is a feature flag per user (`profiles.concierge`, default false since D144; set by an admin).

---

## 5. Architecture

### 5.1 Components

| Component | Owns | Never does |
|---|---|---|
| Next.js UI (Vercel) | Rendering, forms, approval queues, live status | Holds secrets; calls vendors |
| Route handlers / server actions | Auth-scoped reads and writes, gate decisions, starting runs, webhooks, OAuth callbacks | LLM calls, vendor calls, long work |
| Campaign workflow (Trigger.dev) | Stage order, gate pauses, retries, caps, cancellation | Content generation |
| Agent tasks | One bounded job each, typed input and output | Calling other agents; DB writes; sending |
| Function engines | Rubrics, signals, playbooks, templates per function | Code; they are versioned data |
| Supabase Postgres + RLS | Truth, constraints, audit log, usage ledger | Business logic beyond audit and timestamps [DEFAULT] |
| Adapters (`packages/integrations`) | Auth, retries, rate limits, caching, fixture mode, cost logging per vendor | Leaking vendor types into business code |

### 5.2 Runtime split
- **Vercel:** UI and short requests only.
- **Trigger.dev workers:** everything slow, external, expensive or retryable.
- **Supabase:** single source of truth (Postgres, Auth, private Storage, Vault).
- The browser never talks to an LLM, a data vendor or Gmail directly.

### 5.3 Repository layout (pnpm monorepo)
```
repo/
  apps/web/                  Next.js app (UI, route handlers, webhooks, admin)
  trigger/                   workflow and task definitions (Trigger.dev)
  packages/schemas/          zod schemas: DB rows, API payloads, agent outputs
  packages/agents/           one folder per agent: prompt, schema, tools, tests
  packages/engines/          loader and validator for engine packages
  packages/integrations/     claude, apify, apollo, gmail, stripe (unused; Razorpay replaces it, D98), resend, langfuse adapters
  packages/docs/             CV parse, CV render (PDF/DOCX), assignment render
  packages/core/             scoring math, caps, fact-lock, idempotency keys, cost ledger
  engines/pmm/               launch engine: research-only draft 0.1.0 (D93, D96, D103); expert answers pending
  engines/partnerships_b2b_saas/  not started: deferred until PMM shows early product-market fit (D143)
  engines/product/           product management engine package (rubric, signals, playbook, templates, evals); draft, hidden (D93)
  engines/bd/                B2C BD/category engine; draft, hidden (D93)
  supabase/migrations/       SQL migrations, RLS policies, seed
  supabase/tests/            RLS and constraint tests
  evals/                     eval runner, fixtures, practitioner scores
  docs/                      SPEC, BUILD_PLAN, DECISIONS, PROGRESS, QUESTIONS, runbooks
  CLAUDE.md
```

### 5.4 Environments

| Env | Web | Workers | Database | External calls |
|---|---|---|---|---|
| Local | next dev | Trigger.dev dev | Supabase local (CLI, needs Docker) | Fixtures; live only when explicitly enabled |
| Preview | Vercel preview | Trigger.dev preview branch [R7] | Staging project | Fixtures |
| Staging | Vercel staging | Trigger.dev staging | Supabase staging | Real APIs, billing in test mode (Razorpay, D98), allowlisted mailboxes |
| Production | Vercel prod | Trigger.dev prod | Supabase prod | Real |

---

## 6. Tech stack and approved dependencies

Pin exact versions at install. Verify current docs before use.

| Layer | Choice | Notes |
|---|---|---|
| Language | TypeScript strict, Node 24 LTS (pinned in `.nvmrc` and `engines`) | D5 confirmed TypeScript after Phase A audit |
| Package manager | pnpm workspaces | |
| Web | Next.js App Router, React | Server components for reads; server actions for writes |
| UI | Tailwind CSS + shadcn/ui (D9) | Components copied into repo |
| Forms | react-hook-form + zod | Shared schemas |
| Rich edit | Tiptap | Edits saved as diffs |
| Auth | Supabase Auth: Google sign-in, or email and password with no confirmation email at sign-up; the only email is the one that sets a new password (D239, which replaced D22, D176 and the sign-in link of D235) | Google needs an OAuth client per environment; email verification from inside the product comes later |
| DB | Supabase Postgres with RLS; Supabase CLI for migrations | |
| Files | Supabase Storage, private buckets, signed URLs | |
| Secrets (user tokens) | Supabase Vault [3P-4] | |
| Workflows | Trigger.dev v4 (D2): tasks, queues, concurrency keys, idempotency keys, waitpoint tokens [R6][R7][3P-2] | |
| LLM | Anthropic TypeScript SDK; structured outputs [R5]; prompt caching; Batch API [R3] | |
| Web research | Claude web search tool + web fetch of company pages; Apify page fetch as fallback | |
| Jobs data | Public ATS job board feeds first: Greenhouse, Lever, Ashby (keyless public endpoints, per approved company). Fallback: careers page via web fetch, then Apify job actors (Indeed, Google Jobs, Naukri for India) (D14) | Listings only; no LinkedIn job-listing actors (D15 as amended by D190) |
| Enrichment | Apollo REST API [R12][R13] | |
| Outreach email | Gmail API, scope `gmail.send` only (D3) [R2] | |
| Notifications | Resend (D11) | |
| Billing | Razorpay subscription, $99/month in USD (D95, D98, D122): a plan made by `pnpm billing:create-plan`, checkout via the subscription's short_url, access only while Razorpay reports `active`, cancel at period end from settings, manual 30-day activation by an admin for concierge users. The Stripe Checkout, Portal and webhook code stays unused | D98, D122 |
| Documents | react-pdf (PDF), docx (Word) (D8); PDF text extraction library chosen in Phase 1 and logged in DECISIONS (text-layer PDFs only, scanned PDFs rejected with a clear message) (D21b); mammoth (DOCX to text) | |
| Observability | Langfuse (LLM traces, cost per user), Sentry (errors) | |
| Ops alerts | n8n webhook to Slack | Off the critical path |
| Tests | Vitest, Playwright, pgTAP or SQL tests via Supabase CLI | |
| CI | GitHub Actions | |

Any dependency not in this table needs a DECISIONS.md entry.

---

## 7. Data model

All tables have `id uuid pk default gen_random_uuid()`, `created_at`, `updated_at` unless noted. RLS on every table.

| Table | Key columns | Scope |
|---|---|---|
| profiles | user_id (fk auth.users), function, cv_json, seniority, target_markets text[] (e.g. {'US','IN'}), preferences_json, compiled_filters_json, style_notes, concierge bool, role ('user'\|'admin') | Per user |
| subscriptions | user_id, provider (stripe, razorpay, manual), razorpay_subscription_id, razorpay_customer_id, provider_status, status (access status), current_period_end, cancel_at_period_end; Stripe columns unused (D122) | Per user |
| mailboxes | user_id, email, vault_secret_id, status ('connected'\|'revoked'), daily_send_cap default 10 | Per user |
| engine_versions | function, semver, config_json, eval_score, released_at | Global |
| campaigns | user_id, engine_version_id, cycle_start, cycle_end, state ('draft'\|'onboarding'\|'shortlisting'\|'await_g2'\|'active'\|'paused'\|'closed'), paused_reason, caps_json, counters_json (includes `replacements_offered`, `replacements_used`), budget_usd | Per user |
| gates | campaign_id, user_company_id (null for g1, g2; required for g3, g4, g5, enforced by a check constraint), kind ('g1'..'g5'), token_id, status ('waiting'\|'decided'\|'timed_out'), decision_json, decided_at | Per user |
| companies | domain unique, name, stage, size, hq, hq_country, markets text[], careers_url, ats_provider ('greenhouse'\|'lever'\|'ashby'\|'other'\|'unknown'), ats_slug, brief_json, brief_refreshed_at | Global cache |
| company_signals | company_id, type, value_json, source_url, observed_at, weight | Global cache |
| user_companies | campaign_id, company_id, fit_score, fit_breakdown_json, why_you, status ('proposed'\|'rejected'\|'researching'\|'await_g3'\|'await_g4'\|'enriching'\|'drafting'\|'await_g5'\|'sending'\|'tracking'\|'done'\|'failed'\|'no_contact_available'), is_replacement bool, rejection_reason | Per user |
| problem_statements | company_id, function, statement, evidence_json (each item has source_url, observed_at); indexed on (company_id, function) | Global cache (server only; users see statements only through server-side projection) (D21) |
| user_problem_fits | user_company_id, problem_statement_id, matching_win_id, selected bool | Per user |
| assignments | user_company_id, version, template_id, body_json, file_path, status, prompt_version, engine_version_id | Per user |
| roles | company_id, title, url, location, country, remote bool, posted_at, source ('greenhouse'\|'lever'\|'ashby'\|'careers_page'\|'apify_indeed'\|'apify_google_jobs'\|'apify_naukri'), source_job_id, dedup_hash unique, raw_json | Global cache |
| tailored_cvs | user_id, role_id, version, cv_json, fact_map_json, pdf_path, docx_path, status | Per user |
| applications | user_id, user_company_id, role_id, status ('applied'\|'interviewing'\|'offer'\|'not_pursuing'\|'rejected'), status_changed_at (D29) | Per user |
| contacts | company_id, name, title, email, email_status, source, enriched_at | Global cache |
| outreach_messages | user_company_id, contact_id, kind ('initial'\|'follow_up_1'\|'follow_up_2'), subject, body, status ('draft'\|'approved'\|'scheduled'\|'sent'\|'skipped'\|'cancelled'), scheduled_at, sent_at, gmail_message_id, thread_ref, reply_type, reply_marked_at, idempotency_key unique | Per user |
| suppression_list | email unique, reason, created_at | Global |
| contact_touches | contact_id, user_id, touched_at (collision control) | Global (server only) |
| usage_ledger | user_id, campaign_id, step, vendor, units, cost_usd | Per user |
| agent_runs | user_id, campaign_id, agent, prompt_version, engine_version_id, input_hash, output_json, critic_score, cost_usd, trace_id | Per user |
| events | user_id, name, props_json | Per user |
| audit_log | actor_id, action, entity, entity_id, before_json, after_json | Per user |
| processed_events | source, event_id unique | Server only |

**RLS rules**
- Per-user tables: owner-only policy through `auth.uid()` (join through campaigns where needed). Admin access goes through server code with the service role, never through a client policy.
- Global cache and server-only tables: RLS enabled, no client policies. Server code projects only needed fields.
- CI test: a second user gets zero rows from every per-user table.

**Canonical CV JSON (`profiles.cv_json`, D28):** roles[] (employer, title, start, end), each with bullets[] carrying a stable `id`, `text`, `category`, `metrics[]` (numeric tokens with units), `evidence`, `ats_keywords[]`, `weight` (0 to 1), plus extracted facts (employer, title, dates, numbers) used by the fact-lock.

**Indexes:** user_companies (campaign_id, status); outreach_messages (status, scheduled_at); contacts (company_id, title); roles (company_id, posted_at); usage_ledger (user_id, created_at); gates (campaign_id, status); contact_touches (contact_id, touched_at).

**Storage buckets:** `cvs` (private), `generated` (private), `public-assets`. Signed URLs expire after 15 minutes [DEFAULT].

**Retention [DEFAULT]:** deletion on request within 7 days; inactive accounts purged after 12 months; audit log kept 24 months.

---

## 8. Internal API

| Method and path | Purpose | Auth |
|---|---|---|
| POST /api/campaigns | Start cycle: pin engine version, create campaign, trigger run | Session |
| POST /api/gates/:gateId/decision | Record decision, edits, reasons; complete waitpoint token | Session + owner |
| POST /api/cv/upload-url | Signed upload URL (PDF/DOCX, 5 MB max) | Session |
| GET /api/oauth/google/start, /callback | Gmail consent (`gmail.send`), refresh token to Vault | Session |
| POST /api/outreach/:id/mark-sent | Concierge copy-to-send confirmation | Session + owner |
| POST /api/replies/:messageId | Mark reply and type; cancels pending follow-ups | Session + owner |
| POST /api/followups/:id/confirm | "No reply yet" so a follow-up may send | Session + owner |
| POST /api/webhooks/stripe | Subscription lifecycle (unused; a Razorpay webhook replaces it, D98) | Stripe signature |
| POST /api/webhooks/razorpay | Subscription lifecycle; dedupe on razorpay:{event_id}; re-fetches the subscription (D122) | X-Razorpay-Signature (HMAC-SHA256 of the raw body) |
| POST /api/billing/cancel | Cancel the Razorpay subscription at the end of the paid period | Session + owner |
| POST /api/webhooks/apify, /apollo | Run finished; async enrichment results | Shared secret |
| GET /api/export, DELETE /api/account | Export and deletion | Session + re-auth |
| /api/admin/* | Admin console actions (retry step, override draft, pause sends globally) | Admin role check server side |

Webhooks: verify signature first, insert into processed_events (dedupe), return 200 fast, hand work to a task. Apollo may retry webhooks, so handlers must be idempotent [R12].

Error classes: **retryable** (429, 5xx, timeouts: exponential backoff with jitter, max 5 attempts), **terminal** (validation, revoked token, no credits: fail step, pause affected queue or user, notify), **needs human** (critic fails twice, low-confidence match: admin QA queue).

---

## 9. Agents

Agents are bounded functions with an LLM inside. A deterministic workflow decides what runs next.

### 9.1 Contract
```ts
export interface Agent<I, O> {
  id: AgentId;
  promptVersion: string;           // stored on every output row
  tier: "small" | "mid" | "top";
  input: z.ZodType<I>;
  output: z.ZodType<O>;            // JSON Schema generated for structured outputs
  tools: ToolName[];               // whitelist; no tool can write, send or pay
  budget: { maxInputTokens: number; maxOutputTokens: number; maxSearches?: number };
  run(input: I, ctx: AgentContext): Promise<AgentResult<O>>;  // returns data only
}
```

### 9.2 Registry

| # | Agent | Job | Output | Tools | Tier |
|---|---|---|---|---|---|
| A1 | Profile Parser | CV text to structured profile | roles, wins (with metrics, stable ids), skills, industries, seniority | none | Small |
| A2 | Preference Compiler | Preferences + rejection reasons to filters and weight nudges | hard_filters, weight_deltas | none | Small |
| A3 | Company Scout | About 40 candidate companies per cycle in the user's target markets | companies + discovery source | web search, ATS feeds, Apify job actors (fallback) | Mid |
| A4 | Signal Analyst | Hiring and timing signals | signals with url and date | web search | Small |
| A5 | Fit Scorer | Score LLM-judged rubric criteria (code applies weights) | criterion scores + one-line reasons | none | Small |
| A6 | Research Analyst | Cited brief | sections, every claim with source_url + observed_at | web search, Apify page fetch | Mid |
| A7 | Problem Finder | 3 problem statements per playbook | statement, evidence, matching win id | none | Mid |
| A8 | Assignment Writer | Proof of work from a template; layout and length per engine (D118) | body, citations | none | Top |
| A9 | Role Matcher | Rank open roles at approved companies | ranked roles + reasons | none | Small |
| A10 | CV Tailor | Tailor per role under fact-lock | cv_json, fact_map | none | Mid |
| A11 | Stakeholder Mapper | Engine title map to Apollo queries; pick 2 to 4 contacts | contacts + reason | Apollo search | Small |
| A12 | Outreach Writer | Email + 2 follow-ups per contact | subject, body, follow-ups | none | Mid |
| A13 | Critic | Gate every draft before a human sees it | pass/fail + reasons | none | Small (Mid for assignments) |
| A14 | Reply Classifier | Classify forwarded or pasted replies (V1.1) | reply type | none | Small |

### 9.2a Deterministic steps around agents (D23, D24)
- **Prefilter (code, $0):** runs before A5 and A9. Uses engine `hard_filters` plus per-user exclusion lists. Rules: bias toward passing (reject only obvious misses); title-token matching uses word boundaries; role-family exclusions match the title only, never the body; experience rejects only when the upper bound of a stated range is below the user's floor, never on "N+ years"; onsite-city exclusion only when no remote or hybrid signal appears in title, location or the first 1,000 characters; every new exclusion token gets a collision check against plausible senior titles. Ported from gods-i:agents/prefilter.py.
- **Borderline escalation:** A5 and A9 run on the small tier; a score within the engine's `escalation_band` of a threshold is re-scored once on the mid tier. Code applies weights in both cases.

### 9.3 Guardrails (enforced in code)
- **CV fact-lock (D27):** every tailored bullet references source bullet ids in `fact_map`; any employer, title, date or number absent from source facts fails validation. Tailoring selects bullets by id and may rephrase only with: ATS synonym swaps, reordering within a sentence, tense changes, acronym expand or contract. Forbidden: changing or adding numbers, merging bullets, inflating scope, replacing named products or companies with generic terms. The set of numeric tokens (with units) before and after rephrasing must be identical. Length budgets (characters and rendered lines) are enforced in code, not by the prompt. Ported from gods-i:agents/cv_tailor.py and gods-i:master_cv/bullet_pool.yaml rules.
- **Citations:** research claims without `source_url` and `observed_at` are dropped; the critic blocks drafts that cite dropped claims.
- **Prompt injection:** fetched web content is passed as quoted data; research agents have no write, send or pay tools.
- **Generic output:** critic checks that personalisation references a specific signal or problem, enforces banned phrases and length limits per template.
- **Low confidence:** below threshold, route to admin QA queue.

---

## 10. Function engines

An engine is a versioned data package. Agents are shared; engines change behaviour. Adding or tuning a function is a data release.

### 10.1 Package layout
```
engines/<function>/
  engine.yaml       rubric, signals, playbook, templates, stakeholder map, outreach angles
  templates/        assignment and outreach templates (markdown with slots)
  examples/         gold examples written or approved by practitioners
  evals/v1/         10 test profiles + expected properties + practitioner scores
  CHANGELOG.md
```

### 10.2 engine.yaml shape (values are placeholders: DRAFT, needs founder input)
```yaml
function: product
version: 0.1.0
status: draft            # draft | released
selection_rubric:
  hard_filters: [stage_in_preferences, has_public_product_surface]
  criteria:
    - {id: product_surface_depth,  weight: 0.20, judge: llm}
    - {id: domain_overlap,         weight: 0.20, judge: code}
    - {id: stage_fit,              weight: 0.15, judge: llm}
    - {id: hiring_signal_strength, weight: 0.30, judge: code}
    - {id: problem_likelihood,     weight: 0.15, judge: llm}
signals:
  - {type: funding_round,        window_days: 180, weight: 0.35}
  - {type: new_product_leader,   window_days: 120, weight: 0.30}
  - {type: pm_postings_velocity, window_days: 60,  weight: 0.25}
  - {type: major_launch,         window_days: 90,  weight: 0.10}
problem_playbook:
  sources: [app_store_reviews, onboarding_flow, pricing_page, changelog, competitors]
  credible_if: [at_least_2_independent_evidence_items, candidate_has_matching_past_win]
assignment_templates: [teardown_3_fixes, metric_tree_hypothesis, first_90_days_opener]
stakeholder_map: [VP Product, Head of Product, Group PM, Product Recruiter]
outreach_angles: [lead_with_problem, lead_with_shared_context]
critic_rules: {max_words_email: 140, banned_phrases: []}
```
The loader validates engine.yaml with a zod schema; weights in each list must sum to 1.0.

### 10.3 Release rules
- Eval set: 10 fixed profiles per function with expected properties.
- Calibration (D25): score thresholds (approve, review) come from percentiles of scores on a calibration sample (default P75 and P25), stored in engine.yaml and re-tuned as data grows. A new engine version runs in shadow mode (everything routed to admin review) until calibrated.
- Release bar: no automated regressions and practitioner score of at least 7/10 on 80% of items [target].
- A campaign pins the engine version at cycle start. Rollback repoints the version.

### 10.4 Practitioner interview template (for `engines/<function>/INTERVIEW.md`)
1. Which signals tell you a company needs someone like you now, before a role is posted?
2. How do you decide a company is worth your time, and what makes you walk away?
3. Where do you look, from outside, to find a company's real problems in your function?
4. Show a pitch or work sample that got you a meeting. Why did it work?
5. As a hiring manager, what makes you ignore a candidate's outreach?

---

## 11. LLM orchestration

### 11.1 Routing (config file, not hardcoded)

| Tier | Model (D19) | Price | Agents |
|---|---|---|---|
| Small | Claude Haiku 4.5 | from current pricing page | A1, A2, A4, A5, A9, A11, A13, A14 |
| Mid | Latest Sonnet (verify whether Sonnet 5.5 exists alongside Sonnet 5) | from current pricing page | A3, A6, A7, A10, A12 |
| Top | Latest Opus | from current pricing page | A8 |

In task 0.8 the model IDs and prices are read from the current Claude models and pricing pages and written to `config/models.ts` with the doc URL and access date. No Fable models in V1. Prices above are never hardcoded from memory.

### 11.2 Prompt layering and caching
Layers: (1) agent system prompt, (2) engine section + output schema, (3) user profile + compiled preferences, (4) company context. Layers 1 to 3 are a cached prefix. Cache writes cost 1.25x base input (5-minute) or 2x (1-hour); cache reads 0.1x [R3].

### 11.3 Real-time vs batch
Real-time: anything a user waits on. Batch API (50% off input and output [R3]): nightly brief refresh older than 14 days, warm-pool re-scoring, eval runs.

### 11.4 Cost budget [inference]
About $0.49 per approved company and about $8 LLM cost per user per cycle at list prices, before caching and batch discounts. Not included: web search fees, Apify, Apollo credits [unverified]. Per-user cycle budget default `$30` (`campaigns.budget_usd`).

### 11.5 Enforcement
- Each agent declares token and search budgets; the adapter truncates context to budget.
- Before each LLM step, check usage_ledger: 100% of budget pauses the campaign and alerts admin; 150% hard stops.
- Retries: backoff with jitter on 429/overload. Small and mid may fall back one tier up during sustained errors; A8 never falls back down.
- Every output row stores prompt_version and engine_version. Langfuse: one trace per campaign, one span per agent call.

---

## 12. Workflow orchestration

### 12.1 Topology
- One **campaign** parent run per user per cycle: stage order, gates, cycle close.
- One **company pipeline** child run per approved company, concurrency key = user_id.
- **Gates** are waitpoint tokens: create token (no timeout since D145), store token id on `gates`, wait until the UI completes the token [R6][R8][3P-2].
- **Sends** run in a per-mailbox queue, concurrency 1, spaced through the recipient's business hours, keyed `send:{message_id}`.

### 12.2 State machine (two levels, D16)
- **Campaign** (`campaigns.state`): `draft > onboarding > shortlisting > await_g2 > active > closed`. Any state can go to `paused` (cost cap, token revoked, user pause, no subscription; gate timeout only for tokens made before D145) and resume at the same step.
- **Company** (`user_companies.status`, one per approved company): `researching > await_g3 > await_g4 > enriching > drafting > await_g5 > sending > tracking > done`. Any step can go to `failed` after retries, which alerts admin. `no_contact_available` is terminal for the cycle and triggers a replacement offer.
- The campaign is `active` while any company pipeline runs; it closes at cycle end.

### 12.3 Gate pattern (verify API names against current Trigger.dev v4 docs)
```ts
async function gate(campaignId: string, kind: GateKind, userCompanyId: string | null, data?: unknown) {
  // userCompanyId is required for g3, g4, g5 (DB check constraint)
  const token = await wait.createToken({ tags: [campaignId, kind] }); // no timeout (D145)
  await db.gates.insert({ campaignId, userCompanyId, kind, tokenId: token.id, data, status: "waiting" });
  await notify.gateReady(campaignId, kind);
  const res = await wait.forToken<GateDecision>(token);
  if (!res.ok) return pauseCampaign(campaignId, "gate_timeout"); // only tokens made before D145 can time out
  await db.gates.update(token.id, { status: "decided", decision: res.output });
  return res.output;
}
// Route handler after the user decides:
await wait.completeToken(gate.tokenId, decision);
```

### 12.4 Queues [DEFAULT, tune in load test]

| Queue | Key | Limit |
|---|---|---|
| company-pipeline | user_id | 3 per user |
| claude-realtime | global | 20 |
| ats-feeds | global | 10 concurrent requests |
| apify | global | 5 runs |
| apollo | global | 2 + token bucket (bulk endpoint limited to 50% of per-minute rate [R13]) |
| gmail-send | mailbox_id | 1 concurrent, 10/day |
| doc-render | global | 4 |

---

## 13. Integrations

| Service | Use | Mechanics | Failure handling |
|---|---|---|---|
| Claude API | All agents | Messages API, structured outputs [R5], caching, Batch [R3] | Backoff; queue holds work |
| Claude web search tool | Research | Server tool in request; max 8 searches per signal check, 20 for A6 research (D183) [DEFAULT]; fee per search [unverified] | Fall back to Apify page data, mark brief "limited sources" |
| ATS feeds (Greenhouse, Lever, Ashby) | Open roles and posting velocity per approved company | Keyless public job board endpoints; read each vendor's official docs before building; ATS detected from the company careers page (D14) | Retry with backoff; cache roles under 24h; unknown ATS falls through to careers page |
| Careers page fetch | Roles for companies on no supported ATS | Web fetch of the careers page, parsed as quoted data | Fall back to Apify |
| Apify | Fallback job listings (Indeed, Google Jobs; Naukri for India, hidden during the US-only test, D99), company pages | Primary and backup actor per source, canary health check, per-source daily run caps (D26); existing credits | Retry once, then backup actor; cache under 7 days |
| Apollo | Stakeholders | People Enrichment; Bulk People Enrichment up to 10 per call; personal emails/phones not returned by default; waterfall results via webhook [R12][R13] | No credits: pause enrichment queue, alert; contacts cached 90 days |
| Gmail API | Send approved emails | OAuth `gmail.send` (sensitive scope, no security assessment) [R2]; unverified apps capped at 100 new users for the project lifetime [R1]; follow-ups in the same thread [unverified] | 401: pause mailbox, email reconnect link |
| Razorpay | Billing (D98, D122) | REST v1 with basic auth (no SDK): plans, subscriptions (create, fetch, cancel), webhook signature. Test mode only outside production (rzp_test_ key ids). Stripe adapter unused | Dedupe on razorpay:{event_id} |
| Resend | Notifications | Digest + alerts from product domain | Retry; non-critical |
| Langfuse, Sentry | Observability | SDKs in web and workers | Non-blocking |
| n8n | Ops alerts | App posts to n8n webhook, n8n posts to Slack | Non-critical |

**Data sourcing rules:** LinkedIn data is allowed (D190, superseding D15): company pages and posts, company ads, and the public profiles and posts of people at target companies (2 to 15 per company, sized to the team) for research and outreach; LinkedIn job listings are not used; job data from public ATS feeds first, then careers pages, then Apify job actors; Apify for every research data task with tested fallbacks (D189, docs/research/research-tools-2026-10-28.md); incidental people's personal fields (reviewers, commenters, ad authors outside the target company) are dropped before storing; posting-velocity signals come from the same sources; contacts only from Apollo; Apollo terms for end-user use of enriched data to be confirmed by Manish [unverified]; every claim keeps provenance.

**Reply capture (no inbox access):** one-tap "Got a reply" with type (interested, not now, referral, no) in the pipeline screen and daily digest; no follow-up sends until the user confirms "no reply yet"; reply-rate completeness (share of sends with a confirmed outcome) shown next to reply rate.

---

## 14. Documents

| Stage | Design |
|---|---|
| CV ingest | PDF text extraction or DOCX via mammoth, then A1. Scanned PDFs without text layer rejected with a clear message [DEFAULT] |
| Canonical CV | JSON; each bullet has stable id, original text, extracted facts (employer, title, dates, metrics) |
| Tailoring | A10 reorders, emphasises, rephrases; fact_map links each output bullet to source ids; code rejects new facts |
| Rendering | react-pdf and docx from one layout definition; single column, standard headings, no tables or images [unverified ATS guidance] |
| Assignment | Layout per engine (D118). one_page (product, BD): the problem (cited), why it matters, 3 prioritised moves, how the user has done this before, an opening question. kb_brief (PMM): KB §Q8's 8 section types, each with a point-first heading written per company (D120), 800 to 1,000 words, plus a note of 100 words or less; template by level. Shared as a link in the first email to a public, unguessable, not-indexed page /b/<token> with a PDF download (D158); no views are logged |
| Storage | Private bucket, 15-minute signed URLs, key `render:{doc_id}:{version}` |

---

## 15. Security and compliance
- RLS everywhere (section 7). Service role key server-only.
- Gmail refresh tokens in Supabase Vault; least-privilege `gmail.send`.
- Contact emails revealed only at Gate 5; logs redact emails and phone numbers.
- Every email approved by the user and sent one-to-one from their own mailbox; no opt-out line (D154: a job seeker's one-to-one email, nothing is sold); global suppression list.
- Collision control: one outreach per contact per 30 days across all users; max 2 users contacting the same function head per company per week [DEFAULT]. If a contact is blocked, A11 moves to the next title in the engine stakeholder map; if no contact is available, the company becomes `no_contact_available` and the user is offered a replacement company that does not count toward the 15 (D20).
- Logs and Sentry events pass through a redaction step for emails, phone numbers, tokens and connection strings (D30, ported from gods-i:observability/redaction.py).
- No tracking pixels.
- Terms (no placement guarantee) and Privacy live before launch.
- Self-serve export and deletion. audit_log for decisions, sends, overrides, deletions.
- Global "pause all sends" admin switch.

---

## 16. Capacity, caps and guardrails

| Cap per user per cycle [DEFAULT] | Value |
|---|---|
| Approved companies | 15 (replacements for `no_contact_available` companies do not count) |
| Candidate companies scored | about 40 |
| Assignments | 15 |
| Tailored CVs | 10 |
| Enriched contacts | 30 (up to 2 per company; D119) |
| Initial emails | 30 |
| Follow-ups | 2 per contact, stop on reply |
| Sends per mailbox per day | 10 |

Worst case at 100 users per month: 1,500 companies, about 26,000 LLM calls, 4,500 enrichments, 4,500 initial emails [inference]. Load test before first paying user (BUILD_PLAN Phase 5, and a smaller version at end of Phase 2).

---

## 17. Observability and operations

| Signal | Threshold [DEFAULT] | Channel |
|---|---|---|
| failed_step rate | over 2% in 1 hour | Slack via n8n |
| User cost vs budget | any user over 100% | Slack; campaign paused |
| Apollo credits remaining | under 20% | Slack |
| claude-realtime queue depth | over 500 for 15 min | Slack |
| Gate resume latency | over 10 min | Slack |
| Gmail 401 | any | User email now; admin daily summary |
| Critic fail rate per agent | over 15% in a day | Slack |

Runbooks (docs/runbooks/): Gmail token revoked; Google verification issue; Apollo credits/rate limits; Claude sustained overload; Apify output changed; engine rollback; export and deletion; wrong or embarrassing send (global pause, investigate, notify).

---

## 18. Feedback loop and metrics

| Signal | Captured at | Feeds |
|---|---|---|
| Rejection reason | Gate 2 | A2 filters; rubric weights |
| Problem chosen | Gate 3 | Problem playbook |
| Assignment, CV, email edits (diffs) | Gates 3 to 5 | Templates, prompts, user style notes |
| Reply + type | Pipeline, digest | Reply rate by template, angle, signal, contact title |
| Interview outcome | Prompt after reply | North-star learning per engine version |
| Critic failures | Before gates | Prompt fixes |
| Time per gate | UI events | UX friction |
| Cancellation reason | Cancel flow | Business loop |

Loops: per user (real time), per function (weekly), practitioners (monthly blind review of 20 outputs), business (monthly). Every change ships as a versioned engine or prompt release that passes evals. One variable per experiment [founder input].

Metrics: activation (onboarding done and Gate 2 approved within 48h), time to first send, reply rate + completeness, interviews (self-reported), gross margin per user ($99 minus ledger cost), churn with reason.

---

## 19. UI/UX

Principles: the approval queue is the product; show the why (fit breakdown, signals with source and date); evidence on every claim; edit, don't write; batch decisions (Gate 2 under 5 minutes [target]); visible progress per company; one daily digest, no push spam. Mobile-first gates; LCP under 2.5s on mid-range phone over 4G [target].

| Route | Purpose |
|---|---|
| / , /pricing, /terms, /privacy | Marketing and legal |
| /login | Supabase Auth |
| /onboarding/[step] | CV, confirm profile, function, preferences (Gate 1), pay (before shortlisting), connect Gmail (Phase 4+) |
| /app | Dashboard: review queue (everything waiting, oldest first), effort scoreboard (companies researched, briefs approved, emails sent, replies as a count; D166), companies |
| /app/shortlist | 15 cards, fit breakdown, signals, reject chips (Gate 2) |
| /app/company/[id] | Brief with citations, 3 problems, assignment editor, "defend it" checklist (Gate 3) |
| /app/roles | Roles, tailored CV diff with fact-lock markers (Gate 4) |
| /app/outreach | Contacts, drafts, follow-up previews, send windows (Gate 5) |
| /app/pipeline | Sent items, reply capture, follow-up confirmations, application status per role (applied, interviewing, offer, not pursuing, rejected), outcomes |
| /app/settings | Preferences, mailbox, billing portal, export, delete |
| /admin/* | Users, campaign stages, failed steps + retry, cost per user, QA override queue, global send pause |

---

## 20. Sources (accessed 25 Sep 2026 unless dated)
- R1 Google Cloud Help, unverified apps and OAuth user cap: support.google.com/cloud/answer/15549945
- R2 Google, Choose Gmail API scopes: developers.google.com/workspace/gmail/api/auth/scopes
- R3 Claude docs, Pricing (Batch, caching): docs.claude.com/en/docs/about-claude/pricing
- R4 Claude pricing page: claude.com/pricing
- R5 Claude docs, Structured outputs: platform.claude.com/docs/en/build-with-claude/structured-outputs
- R6 Trigger.dev v4 beta (waitpoint tokens): trigger.dev/blog/v4-beta-launch
- R7 Trigger.dev README features: github.com/triggerdotdev/trigger.dev
- R8 Trigger.dev changelog, Waitpoints: trigger.dev/changelog/waitpoints
- R12 Apollo docs, People Enrichment: docs.apollo.io/reference/people-enrichment
- R13 Apollo docs, Bulk People Enrichment: docs.apollo.io/reference/bulk-people-enrichment
- R14 Hunter, State of Cold Email 2025: hunter.io/the-state-of-cold-email
- 3P-2 Trigger.dev tasks skill (triggerdotdev on Smithery): smithery.ai/skills/triggerdotdev/trigger-tasks
- 3P-4 MakerKit, Supabase Vault (25 Jan 2026): makerkit.dev/blog/tutorials/supabase-vault
- 3P-7 G2, Claude API pricing: g2.com/articles/claude-api-pricing
