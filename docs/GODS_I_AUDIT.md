# Gods-i audit (commit 95ecec85c2aa54775da7dc25e3c02e7fa15f3d58, 2026-10-04)

Scope: fresh clone at `../_reference/gods-i` (115 tracked files, 32 commits, 2026-05-19 to 2026-06-08) plus the two approved local extras copied to `../_reference/gods-i-local-extras/` (`config/preferences 5.59.52 PM.yaml`, `docs/superpowers/`). Paths below are relative to the clone unless prefixed `extras:`. Personal values (salary, contact details, CV content) are described as rules and never copied here. Method: three read-only subagent sweeps, then spot checks of key claims in the main session (model IDs, actor IDs, score schema, RLS comment, absence of outreach code).

## 1. Summary
- Stack: Python 3.11+ (uv), Anthropic SDK + `instructor`/pydantic, psycopg3 on Supabase Postgres, Apify, Tavily, Langfuse v4, Sentry, Streamlit dashboard, VPS + systemd. About 6.3k LOC of tests, 398 offline tests pass.
- Maturity: solid single-user MVP for a **job-first** pipeline (scrape, prefilter, LLM filter, research, CV). No outreach, Apollo, Gmail, stakeholder, assignment or problem-finding code exists.
- Reuse verdict: the value is mostly **language-neutral data and rules** (Apify actor IDs and input quirks, rubric structure, prefilter rules, CV fact-preservation rules, prompts, calibration method). Python logic is thin, single-user and needs rewriting for multi-tenancy, retries, RLS and per-claim provenance anyway.
- D5 recommendation: **TypeScript end to end** (keep SPEC default). Details in section 3 and 9.

## 2. Inventory

| Area | Path | Tech | Notes |
|---|---|---|---|
| Orchestrator | `main.py` (622 LOC) | Python argparse | Cron tick: scrape, prefilter, filter; `--dry-run`, `--filter-only` |
| Agents | `agents/` (8 files, 3.5k LOC) | Python | radar (persistence), prefilter, filter, research, cv_tailor, cv_generator, canva_worker |
| LLM layer | `llm/claude_client.py`, `llm/router.py`, `llm/audit.py` | anthropic 0.101.0, instructor 1.15.1 | Task-to-model routing from YAML; every call logged to audit_log + Langfuse; no retries by design (`llm/claude_client.py:3-5`) |
| Config | `config/model_routes.yaml`, `config/apify_actors.yaml`, `config/filter_weights.yaml`, `config/preferences.yaml`, `config/profile_loader.py` | YAML | Engine-level config split from per-user profile |
| Profiles | `profiles/template.yaml`, `profiles/manish.yaml` | YAML | Per-user lanes, signals, exclusions, queries, thresholds (personal) |
| CV source | `master_cv/cv_master.md`, `master_cv/bullet_pool.yaml`, `master_cv/canva_template_map.yaml` | Markdown/YAML | Personal CV data and a bullet pool with ids, metrics, weights |
| Prompts | `prompts/filter_v1.md`, `filter_v2.md`, `research_v1.md`, `cv_tailor_v1.md`, `canva_worker_v1.md` (514 lines) | Jinja markdown | Versioned |
| Schemas | `schemas/filter.py`, `schemas/research.py`, `schemas/cv_draft.py` | pydantic 2.13.4 | Structured outputs |
| Scrapers | `scrapers/*_apify.py`, `scrapers/_actor_inputs.py`, `scrapers/_types.py` (1.7k LOC) | apify-client 2.5.0 | LinkedIn jobs, Naukri, Indeed, Wellfound (disabled), WTTJ, IIMJobs (unused) |
| Tasks | `tasks/cost_tracking.py`, `apify_cost.py`, `rate_limiting.py`, `hashing.py`, `notifications.py` | Python | Cost caps, daily run caps, dedup hash, Slack alerts |
| DB | `db/migrations/001-009*.sql`, `db/queries.py` | Postgres (Supabase) via psycopg 3.3.4 | user_id on every table, RLS deferred |
| Observability | `observability/sentry_init.py`, `langfuse_init.py`, `redaction.py`, `docker-compose.yml` | sentry-sdk 2.59.0, langfuse 4.6.1 | Self-hosted Langfuse compose |
| Dashboard | `dashboard/app.py`, `dashboard/pages/*`, `dashboard/shared/job_card.py` | streamlit 1.57.0 | Review queue, actioned jobs, run log, cost |
| Deploy | `deploy/systemd/gods-i-dashboard.service`, `deploy/launchd/com.godsi.tunnel.plist` | systemd, launchd | VPS + autossh tunnel |
| Specs/docs | `spec/` (5 files, 2k LOC), `docs/RUNBOOK.md`, `README.md`, extras:`docs/superpowers/` (4 plans/specs) | Markdown | Engineering spec v3, amendments, principles, operations |
| Scripts | `scripts/` (8 files) | Python | One-off smoke, calibration, scale-proof scripts |
| Tests | `tests/` (22 files, 6.3k LOC) | pytest 9.0.3, pytest-mock 3.15.1 | `pyproject.toml` testpaths; autouse stub in `tests/conftest.py` |

Other direct deps (locked in `uv.lock`): tavily-python 0.7.24, structlog 25.5.0, python-dotenv 1.2.2, pyyaml 6.0.3, jinja2 3.1.6. Licences: not verified per package; psycopg is LGPL-3.0 (not verified against package metadata). Nothing from Gods-i is imported at runtime, so licence exposure only applies to code we copy.

## 3. Reuse matrix

| Component | Path | What it does | Verdict | Reason | SPEC section | Effort |
|---|---|---|---|---|---|---|
| Apify actor IDs + caps | `config/apify_actors.yaml:21-88` | Primary/backup actor per board with pricing notes and daily run caps | PORT AS-IS (data) | Listing-only actors, verified costs and failover rationale; re-check current actor schemas and prices before use | 13, A3, A9 | S |
| Actor input adapters | `scrapers/_actor_inputs.py:85-508` | Canonical query to per-actor input; documents schema drift and fixed bugs | PORT WITH CHANGES | High-value quirks (e.g. Naukri `experience` single int-string, Indeed lowercase ISO country); fold into one TS Apify adapter with fixture mode | 13, A3, A9 | M |
| Job normalisation | `scrapers/_types.py:14-23`, `scrapers/*_apify.py` | Multi-key field fallback into one job shape, primary-to-backup failover | PORT WITH CHANGES | Field maps are language-neutral; failover belongs in the adapter | 13, A9 | M |
| Dedup hash | `tasks/hashing.py:9-35` | sha256 of source + source_job_id, else normalised title/company/url | PORT AS-IS | Deterministic; matches idempotency invariant | 7, 12 | S |
| Prefilter rules | `agents/prefilter.py` | $0 deterministic rejects before any LLM call | PORT WITH CHANGES | Rules are general; lists move to per-user preferences and engine hard_filters | A2, 10.2 | S |
| Fit rubric structure | `config/filter_weights.yaml:16-21`, `prompts/filter_v2.md` | 5 weighted criteria, versioned weights, band scoring guidance | PORT WITH CHANGES | Scores jobs not companies; the LLM returns the weighted total (`schemas/filter.py:40`), SPEC requires code to apply weights | A5, 10.2 | M |
| Borderline escalation | `agents/filter.py:194-218` | Re-score near thresholds on a bigger model | PORT WITH CHANGES | Useful cost pattern; not in SPEC (see section 4) | A5, 11 | S |
| Calibration thresholds + shadow mode | `agents/filter.py:225-244`, `spec/spec_v3_amendments.md:435-452` | Thresholds from P75/P25 of a calibration sample; shadow routes all to review | PORT WITH CHANGES | Method fits engine release evals | 10.3 | S |
| Model routing | `config/model_routes.yaml:11-38`, `llm/router.py:27-123` | Task-to-model map in YAML, one call path with audit | PORT WITH CHANGES | Same idea as SPEC 11.1 (config, not hardcoded) but keyed by task; add retries and tier fallback | 11.1, 11.5 | S |
| Model IDs + price table | `config/model_routes.yaml:13-31`, `llm/claude_client.py:27-34` | `claude-opus-4-7`, `claude-sonnet-4-6`, `claude-haiku-4-5` | REWRITE | Outdated vs current models; prices must come from current docs | 11.1 | S |
| Claude client | `llm/claude_client.py` | instructor-based structured output, cost estimate | REWRITE | SPEC uses native structured outputs from zod; raw-text path calls `client.chat.completions.create` on an Anthropic client (`:108`), likely broken (not verified) | 11, 13 | S |
| Langfuse setup | `llm/audit.py:31-116`, `observability/langfuse_init.py` | One trace per call, trace id in audit_log | PORT WITH CHANGES | SPEC wants one trace per campaign, one span per agent; compose pins server `langfuse/langfuse:2` while SDK is v4 (compat not verified); we use Langfuse cloud | 11.5, 17 | S |
| PII redaction | `observability/redaction.py` | Scrubs secrets/PII before Sentry and logs | PORT WITH CHANGES | Born from a real credential-in-log incident (`spec/principles.md:449-500`) | 15, 17 | S |
| Cost caps | `tasks/cost_tracking.py`, `tasks/apify_cost.py`, `tasks/rate_limiting.py` | Daily/stage USD caps, projected spend, per-source run caps | PORT WITH CHANGES | Concepts map to usage_ledger, per-campaign budget, Trigger.dev queues | 11.5, 12.4, 16 | M |
| Research agent | `agents/research.py`, `schemas/research.py`, `prompts/research_v1.md` | Tavily search, Opus synthesis into a company dossier | REWRITE | Flat source list (`schemas/research.py:219`), no per-claim source_url/observed_at; Tavily not in SPEC; hiring manager stubbed | A4, A6 | L |
| Company tier / lane vocab | `schemas/research.py:40-200`, `prompts/research_v1.md:23-48` | Controlled taxonomy (tier ladder, lanes) | PORT WITH CHANGES | Candidate engine content, DRAFT | 10.2 | S |
| CV tailor + validator | `agents/cv_tailor.py:126-258`, `schemas/cv_draft.py`, `prompts/cv_tailor_v1.md` | Select bullets by id from a pool; code checks ids, quotas and that numeric tokens are unchanged | PORT WITH CHANGES | Closest thing to SPEC fact-lock; add employer/title/date checks and `fact_map` | A10, 9.3, 14 | M |
| Bullet pool schema | `master_cv/bullet_pool.yaml:34-120` | Per-bullet id, category, metrics, evidence, ats_keywords, weight | PORT WITH CHANGES (schema only) | Good model for canonical CV JSON; content is personal | A1, 14 | S |
| CV length enforcement | `agents/cv_generator.py:152-230,424-438` | Char and rendered-line budgets enforced in code | PORT WITH CHANGES (rule) | LLMs treat char budgets as soft | A10, 14 | S |
| Canva worker | `agents/canva_worker.py`, `master_cv/canva_template_map.yaml`, extras:`docs/superpowers/specs/2026-05-22-canva-worker-design.md` | Claude Code subprocess drives Canva MCP on one design | DROP | Single design, consumer-subscription auth, not multi-tenant; SPEC 14 uses react-pdf/docx | 14 | n/a |
| Dashboard | `dashboard/` | Streamlit review queue, actioned jobs, run log, spend | REWRITE (ideas only) | Next.js; reuse status tabs and cost page IA | 19 | M |
| HITL | `db/migrations/001_initial_schema.sql:15-16`, `config/preferences.yaml:31`, `dashboard/shared/job_card.py:144` | Status-based stop points, shadow mode, manual buttons | REWRITE | SPEC uses waitpoint gates | 4, 12.3 | M |
| DB schema | `db/migrations/001-009` | user_id everywhere, unique dedup indexes, enums | REWRITE | RLS deferred (`001_initial_schema.sql:11-12`); model differs from SPEC 7 | 7 | M |
| Profile template | `profiles/template.yaml`, `config/profile_loader.py` | Per-user profile schema | PORT WITH CHANGES | Good basis for Gate 1 preferences shape | 4.1, 10 | S |
| Notifications | `tasks/notifications.py:51-91` | Batched Slack alerts | REWRITE | SPEC: Resend for users, n8n for ops | 13, 17 | S |
| Scheduling + deploy | `main.py`, `deploy/*`, `docs/RUNBOOK.md` | Cron tick on a VPS | DROP | Trigger.dev + Vercel | 5, 12 | n/a |

D5 impact: of the PORT rows, the language-neutral ones (actor IDs, input quirks, field maps, rubric, prompts, rules, taxonomy) port to either language at the same cost. The Python-specific logic worth keeping (prefilter, numeric-token validator, dedup hash, escalation, cost caps) is about 1.5k LOC of straightforward code; rewriting it in TS is effort S to M. A Python backend would split the stack (Next.js and Trigger.dev are TS-first) and break the single zod schema source. Hence TypeScript.

## 4. Unknowns: in Gods-i, not in SPEC

| Item | Path | What it does | Needed in V1? | Recommendation |
|---|---|---|---|---|
| Deterministic prefilter | `agents/prefilter.py` | Rejects obvious misses before LLM spend | Yes | Make it the code layer of A2/hard_filters; add to SPEC 9 |
| Borderline model escalation | `agents/filter.py:194-218` | Re-score near thresholds on a stronger tier | Yes | Add to SPEC 11 as a cost pattern for A5/A9; DECISIONS entry |
| Calibration + shadow mode | `agents/filter.py:225-244`, `config/preferences.yaml:31` | Derives thresholds from data; holds output until calibrated | Yes | Use in engine release (10.3) and new-user first cycle |
| Primary/backup actor failover + canary | `config/apify_actors.yaml`, `scrapers/naukri_apify.py:28`, `main.py:249-270` | Board resilience | Yes | Build into Apify adapter (no env mutation) |
| Per-source daily run caps | `config/apify_actors.yaml:28-82` | Bounds Apify spend | Yes | Map to SPEC 12.4 queues and 16 caps |
| Tavily web search | `agents/research.py:220-310` | Search + extract for research | No | Drop; SPEC uses Claude web search + Apify |
| India job boards (Naukri, Indeed IN, IIMJobs stub) | `scrapers/naukri_apify.py`, `scrapers/iimjobs_apify.py` | India coverage | Depends on target market | Question for Manish (Q-A1) |
| Application status lifecycle | `dashboard/shared/job_card.py:144`, extras:`docs/superpowers/specs/2026-05-22-actioned-jobs-page-design.md:34-63` | applied / interviewing / offer / not_pursuing / rejected | Likely | Add to /app/pipeline and SPEC 18 interview outcome |
| Prompt calibration harness | `scripts/calibration_filter_run.py` | A/B prompt versions over cached rows | Yes | Feed into `evals/` design |
| JD truncation for cost | `config/preferences.yaml:40-44` | Send only first ~2k chars of JD | Yes | A9 input budget rule |
| Email verifier key (NeverBounce), PhantomBuster key | `.env.example` | Planned, not implemented | No | Drop PhantomBuster (LinkedIn automation). NeverBounce: Apollo verified-only covers it; question Q-A6 |
| Awards / headline variants by company type | `master_cv/cv_master.md:96-134` | CV presentation varies by target type | Maybe | DRAFT engine content for A10 |

## 5. Not needed for V1
- Canva worker and template map: single design, consumer subscription auth (`agents/canva_worker.py`).
- Streamlit dashboard code (ideas reused only) (`dashboard/`).
- VPS deploy, autossh tunnel, systemd, RUNBOOK host details (`deploy/`, `docs/RUNBOOK.md`).
- Tavily integration (`agents/research.py:220-310`).
- Slack notification module (`tasks/notifications.py`).
- Dead code: `scrapers/iimjobs_apify.py` (imported nowhere), `agents/radar.run_linkedin` (scripts/tests only), pandoc render path in `agents/cv_tailor.py` (`render_pdf`, `select_and_compose`; tests only), `cv_generator.enqueue_cv_run` (tests only), `prompts/filter_v1.md` (calibration only), `scripts/*`, `dashboard/app.py:9` reference to a missing page. Unused tables contacts, outreach_messages, user_subscriptions, usage_daily (no writers found; partly not verified).
- Personal data: `profiles/manish.yaml`, `master_cv/*`, `prompts/cv_tailor_v1.md` personal content, seeded user in `001_initial_schema.sql`.
- Single-user mechanics: `active_profile` (`config/preferences.yaml:21`), `USER_ID`/`GMAIL_USER` env resolution (`dashboard/pages/1_Job_Review_Queue.py:76-85`), `os.environ` mutation for routing (`main.py:263`), YAML read at import (`llm/router.py:36`), local `cv_drafts/` output.

## 6. Risks found

| Risk | Evidence path/commit | Severity | Fix |
|---|---|---|---|
| Secrets in current tree | None real. Fake keys in `tests/test_redaction.py:27-113`; local Langfuse dev defaults (DB password, NEXTAUTH_SECRET, SALT) in `observability/docker-compose.yml:23,43-45` | Low | Do not port; env vars only |
| Secrets in git history | None found across all 32 commits (`git log -p --all` pattern scan; no `.env`, `*.pem`, `credentials*.json` ever added). `.env.example` holds blank keys plus a personal email default (`.env.example:33,49`) | Low | Keep `.env*` ignored; secret scan in Phase 5.6 |
| Local extras | `extras:` both paths scanned; one pattern hit (`docs/superpowers/plans/2026-05-22-actioned-jobs-page.md:391`) is a variable name, not a secret | None | n/a |
| Keys to rotate | None: no real third-party API key (Anthropic, Apify, Tavily, Langfuse cloud, Sentry, Supabase, Slack, Canva) was found in code or in any of the 32 commits. The only credentials present are the self-hosted Langfuse defaults in `observability/docker-compose.yml:23,43-45` (service: local Langfuse Docker stack: its Postgres password, NEXTAUTH_SECRET, SALT). Rotate them only if that stack ever ran on a reachable host such as the VPS (not verified) | Low | Change those values on any running instance; they are not ported |
| Narrow `.gitignore` | `.gitignore:1-2` covers `.env`, `.env.local` only | Low | Our repo uses `.env*` + `!.env.example` (done in A.1) |
| PII committed (CV text, contact line, phone) | `master_cv/bullet_pool.yaml`, `master_cv/cv_master.md:26`, `master_cv/canva_template_map.yaml:254` | Medium (repo is PRIVATE per `gh repo view`) | Keep private; never copy into our fixtures |
| No RLS | `db/migrations/001_initial_schema.sql:11-12` | High if ported | RLS invariant already in CLAUDE.md |
| Single-user identity hardcoded | `profiles/manish.yaml:20-25`, `config/preferences.yaml:21`, `dashboard/pages/1_Job_Review_Queue.py:76-85`, `agents/canva_worker.py:59-61` | Medium | Session user + per-user rows |
| Tests touched production DB (past incident) | `tests/conftest.py` docstring; `tests/test_cv_generator_canva_helpers.py` writes rows with no skip guard | Medium (lesson) | Our tests: local Supabase only, fixtures for vendors |
| LinkedIn | Listing actors only: `valig~linkedin-jobs-scraper`, backup `curious_coder~linkedin-jobs-scraper` (`config/apify_actors.yaml:23-24`); backup sets `scrapeCompany: True` (`scrapers/_actor_inputs.py:138`, company data). No people/profile scraping in code. PhantomBuster LinkedIn fallback planned (`spec/spec_v3_amendments.md:188-190`), not built | Medium (board ToS) | Keep listing-only; never port PhantomBuster; confirm company-data use (Q-A3) |
| Third-party scraping of Naukri, Indeed, WTTJ | `config/apify_actors.yaml:30-88` | Medium | Per-source ToS review; prefer ATS feeds (Greenhouse, Lever, Ashby) where possible (Q-A2) |
| Consumer subscription used as backend | `agents/canva_worker.py:1-61`, `README.md:87` (Claude Code Max drives Canva MCP) | Medium | Dropped; all LLM calls via API key adapter |
| Absolute local paths, VPS IP | `deploy/launchd/com.godsi.tunnel.plist`, `docs/RUNBOOK.md:7,110,160`, `tests/test_cv_generator.py:215,256` | Low | Not ported |
| Real company names and personal profile in fixtures | `tests/test_prefilter.py:78-244`, `tests/test_profile.py` | Low | Synthetic fixtures only |
| Licences | Not verified per package; psycopg LGPL-3.0 (not verified) | Low | We copy logic, not packages |

## 7. Founder learnings to migrate into engines
All become `DRAFT: needs founder input` content in Phase 1 with a `gods-i:<path>` source note. E = engine-level, P = personal (goes to user preferences, not the engine).

| Rule or heuristic | Path | Target engine section |
|---|---|---|
| Bias toward passing: a false reject costs more than a false pass; code rejects only obvious cases (E) | `agents/prefilter.py:9-14` | selection_rubric.hard_filters (principle) |
| Reject placeholder/talent-pool/staffing postings by title pattern (E) | `agents/prefilter.py:154`, `profiles/manish.yaml:312-329` | hard_filters |
| Excluded industries matched in title, company or JD head (E rule, P list) | `agents/prefilter.py:168`, `profiles/manish.yaml:288-302` | hard_filters + user preferences |
| Excluded role families matched on title only, never JD body (E rule, P list) | `agents/prefilter.py:183`, `profiles/manish.yaml:231-286` | hard_filters + user preferences |
| Junior tokens matched with word boundaries ("intern" hit "International") (E) | `agents/prefilter.py:63` | hard_filters |
| Never substring-match "Associate" (false-rejects AVP, Associate Director); run a collision audit before adding any title token (E) | `profiles/manish.yaml:236-245`, `spec/operations.md:323-360` | hard_filters + critic_rules |
| Reject on experience only if the range's upper bound is below the floor; never on "N+ years" (E) | `agents/prefilter.py:68-122` | hard_filters |
| Onsite-city exclusion only when no remote/hybrid signal anywhere in title, location, JD head (E rule, P cities) | `agents/prefilter.py:76-82,235` | hard_filters + user preferences |
| Five criteria with versioned weights summing to 1.0 (lane, seniority, company, location, keyword density) (E structure, P tuning) | `config/filter_weights.yaml:16-21` | selection_rubric.criteria |
| Judge lane fit from JD body, not title; title-bait scores low (E) | `prompts/filter_v2.md:56-61` | criteria |
| Large-org/GCC "Manager" with 8-10+ yrs equals startup "Senior" (E) | `prompts/filter_v2.md:67-71` | criteria |
| Penalise seniority mismatch both ways (junior and CXO) (E; conflicts with personal floor, see Q-A5) | `prompts/filter_v2.md:73-77` | criteria |
| Penalise hard tech-stack gaps the CV cannot back; ignore soft-skill wording gaps (E) | `prompts/filter_v2.md:113-122` | criteria |
| Location score bands (remote/preferred, relocation hybrid, other onsite, excluded) (E structure) | `prompts/filter_v2.md:93-111` | criteria |
| Deal-breakers reported to the human, code owns the gate (E) | `prompts/filter_v2.md:136-146` | critic_rules |
| Thresholds from calibration percentiles, shadow mode until calibrated, escalate only near thresholds (E method, P values) | `agents/filter.py:194-244`, `spec/spec_v3_amendments.md:435-452` | selection_rubric thresholds |
| JD head (~2k chars) carries lane and seniority; tail is boilerplate (E) | `config/preferences.yaml:40-44` | signals (ops) |
| Positive company signals: early stage to Series C, SaaS, AI-native, DevTools/PLG, "0-1", P&L ownership, category creation (E; some weighting P) | `profiles/manish.yaml:135-168` | signals |
| Negative signals: agency, freelance, stealth, MLM, crypto trading, contractor roles (E) | `profiles/manish.yaml:170-178` | signals |
| Seed-stage roles need proof (funding, founder record, investors) (E); tolerance for vague seed JDs is personal (P) | `profiles/manish.yaml:181,184` | signals + user preferences |
| GCC (India arm of global parent) strongly favoured (P) | `profiles/manish.yaml:182` | user preferences |
| Company tier first-match ladder (F500 > GCC > AI-native > startup > mid-stage > unclear), tier independent of lane (E, India-specific framing) | `prompts/research_v1.md:33-48` | signals (taxonomy) |
| "Is this worth 15 minutes" verdict; red flags: confidential employer, no web presence, generic name; when unsure say unverified (E) | `prompts/research_v1.md:57-66` | critic_rules |
| Research claims only from fetched sources; thin verified beats thick speculative (E) | `prompts/research_v1.md:17-19,109,138` | critic_rules (A6) |
| Controlled lane vocabulary; never invent a lane (E) | `prompts/research_v1.md:23-31` | problem_playbook / stakeholder_map taxonomy |
| Drop search queries with zero approvals outside location prefs (E process) | `profiles/manish.yaml:504-508` | user preferences (feedback loop) |
| CV: select, never generate; bullets by id (E) | `prompts/cv_tailor_v1.md:3-10` | A10 CV tailoring guardrail |
| CV forbidden edits: change numbers, add metrics, merge bullets, inflate scope, genericise named products (E) | `master_cv/bullet_pool.yaml:20-26` | A10 guardrail |
| CV allowed edits: ATS synonym swap, reorder, tense, acronym expand/contract (E) | `master_cv/bullet_pool.yaml:15-19` | A10 guardrail |
| Numeric tokens must be identical before and after rephrasing, enforced in code (E) | `agents/cv_tailor.py:224-258` | A10 fact-lock |
| Prefer high-weight, metric-bearing bullets; never two bullets with the same metric (E) | `master_cv/bullet_pool.yaml:437-452` | A10 |
| Length budget is a hard rail over relevance; enforce chars and rendered lines in code (E) | `prompts/cv_tailor_v1.md:52-58`, `agents/cv_generator.py:162-166` | A10 |
| One page (max 1.25), ATS-safe, standard headings, acronym + expansion on first use, JD keywords only where backed (E) | `master_cv/cv_master.md:91-171` | A10 / SPEC 14 render rules |
| Drop awards for startup/AI-native targets, show a few for GCC/F500 (E heuristic) | `master_cv/cv_master.md:131-134` | A10 / outreach_angles |
| Email first; LinkedIn only as manual fallback (E) | `spec/job_agent_engineering_spec_v3.md:20` | A12 / outreach_angles |
| Follow up after 2 to 3 days without reply (E) | `spec/job_agent_engineering_spec_v3.md:21` | A12 (SPEC timing differs, Q-A4) |
| Human approves every send; never auto-advance past a wait state (E) | `spec/job_agent_engineering_spec_v3.md:22,50`, `spec/spec_v3_amendments.md:43-51` | critic_rules (already SPEC) |
| No outreach tone rules, banned phrases or templates exist (`prompts/outreach_v1.md` planned, not in repo) | `spec/job_agent_engineering_spec_v3.md:280` | outreach_angles, critic_rules: needs founder input |

Preferences file diff (extras:`config/preferences 5.59.52 PM.yaml` vs tracked `config/preferences.yaml` + `profiles/manish.yaml`): the local file is an older single-file v2 written before the engine/profile split; the earliest tracked commit (3764a18) is already v4, so this file is the only record of v2.
- Moved to the profile in v4: identity, role lanes, company signals, locations, hard exclusions, search queries, thresholds, alert channel.
- New in v4: JD body length cap, filter concurrency, twice-daily cron, separate research and CV daily cost caps, research timeouts, escalation band width, placeholder title patterns, seed-vagueness tolerance note.
- Changed: score scale 0-10 to 0-100 with calibration-derived cuts; shadow mode moved from an impossible threshold to code-forced review; onsite exclusion renamed; seniority floor restructured; LinkedIn experience levels to numeric codes; per-query result caps.
- Removed: "Associate" (collision) and intern/trainee tokens (now regex); three non-India remote Indeed queries; Wellfound keyword queries (disabled).
- Added: 24 role-family exclusions and 4 industries from validation runs.
- No salary floor or compensation rule exists in any version (relevant to SPEC Gate 1 "salary floor").
Learning from the diff: exclusion lists grew from real false positives, and every substring rule needed a collision check. That is engine-level process knowledge.

## 8. Tests
Run in a scratchpad copy (not the clone) after `uv sync --frozen` on Python 3.13.1, with API keys and `DATABASE_URL` unset and HTTP(S) proxies pointed at a dead port so no live call could succeed:
```
env -u ANTHROPIC_API_KEY -u APIFY_TOKEN -u TAVILY_API_KEY -u DATABASE_URL -u LANGFUSE_PUBLIC_KEY -u LANGFUSE_SECRET_KEY -u SENTRY_DSN -u SLACK_WEBHOOK_URL -u CANVA_API_KEY HTTP_PROXY=http://127.0.0.1:9 HTTPS_PROXY=http://127.0.0.1:9 .venv/bin/python -m pytest -q -p no:cacheprovider --ignore=tests/test_cv_generator_canva_helpers.py -rs
```
Result: `2 failed, 398 passed, 5 skipped, 1 warning in 41.35s`
- Failed: `tests/test_cv_generator.py::test_prepare_cv_run_short_circuits_before_select_when_cap_exhausted` and `tests/test_research_agent.py::test_research_job_refuses_when_cap_exhausted`, both `RuntimeError: DATABASE_URL not set` from `tasks/cost_tracking.py:283` and `:192`. They need a DB; nothing connected.
- Skipped (not run by design): `tests/test_cv_generator_canva_helpers.py` (whole file; writes rows to a live Postgres, no skip guard).
- Skipped by the suite: `tests/test_adapter_drift.py:337` (Wellfound disabled), `tests/test_cv_generator.py:439` and `tests/test_research_agent.py:196,209,294` (DATABASE_URL not set).
- Pandoc/tectonic PDF tests in `tests/test_cv_tailor.py` ran (local binaries present).
- Clone integrity: `git -C ../_reference/gods-i status --porcelain` printed nothing.
- Not verified: live Apify actor schemas and prices, Langfuse server/SDK compatibility, raw-text Claude path.

## 9. Proposed changes to SPEC / BUILD_PLAN
Not applied. Each needs approval and a DECISIONS.md row.
1. D5: confirm TypeScript end to end (no SPEC change).
2. SPEC 9.2 / 9.3: add a deterministic prefilter step (code, $0) before A5 and A9, using engine hard_filters and per-user exclusion lists; port the Gods-i rules (word-boundary tokens, title-only role-family match, range-upper-bound experience rule, remote-signal check).
3. SPEC 11: add borderline escalation (re-score on the next tier only within a band around thresholds) for A5 and A9.
4. SPEC 10.3: add calibration method (thresholds from score percentiles on a sample) and shadow mode for a new engine version.
5. SPEC 13 (Apify): primary + backup actor per source with a canary check and per-source daily run caps; seed actor IDs and input quirks from `config/apify_actors.yaml` and `scrapers/_actor_inputs.py`, re-verified against current actor docs.
6. SPEC 11.1 + BUILD_PLAN 0.8 (revised per Q7): in task 0.8, read the current Claude models and pricing pages and fill the routing config from them; verify whether Sonnet 5.5 exists alongside Sonnet 5. Mapping: Small = Haiku 4.5, Mid = latest Sonnet, Top = latest Opus. No Fable models in V1. Prices live in config with the doc URL and access date. (Gods-i's 4.6/4.7 IDs are outdated.)
7. SPEC 14 / 9.3 fact-lock: add the Gods-i rules explicitly: select-by-id, numeric-token equality, allowed vs forbidden edits, length budget enforced in code.
8. SPEC 7: add canonical CV bullet fields (category, metrics, evidence, ats_keywords, weight) from the bullet pool schema.
9. SPEC 4.1 / 19: add an application status lifecycle (applied, interviewing, offer, not pursuing, rejected) to /app/pipeline.
10. SPEC 15 / 17: port the PII redaction rule for logs and Sentry.
11. SPEC 13: decide target geographies and job boards (India boards vs global; ATS feeds); see Q-A1, Q-A2.
12. BUILD_PLAN 1.2: list the section 7 rows as the seed DRAFT content for `engines/product`; INTERVIEW.md adds outreach tone and banned phrases (none exist in Gods-i).
13. BUILD_PLAN 1.16: reuse the calibration-harness idea (A/B prompt versions on cached inputs) in the eval runner.
14. BUILD_PLAN "How this plan runs" + Phase 0 (revised per Q10): Phase A is the exception and commits locally to `main`. Phase 0 starts by adding the GitHub remote, pushing `main`, then working on branch `phase-0`.

From the answers to the kickoff gaps (QUESTIONS Q1 to Q13, answered 2026-10-04):

15. DECISIONS D3 (Q1): new row superseding D3: "Gmail API with gmail.send only; Google verification submitted once D7 and legal pages are live; approval required before Phase 4 reaches real users." Verification is decoupled from Phase 0; concierge users never connect Gmail. SETUP_CHECKLIST "End of Phase 0 / before Phase 2" Google verification item reworded to match. D7 stays pending.
16. BUILD_PLAN 0.6 + SPEC 6 + SETUP_CHECKLIST (Q2): Phase 0 ships email magic link only. Google sign-in moves to Phase 2 (new task, once the domain exists). SETUP_CHECKLIST gets "Google OAuth client for Supabase Auth" under "Before Phase 2". Phase 0 exit check "sign up" uses magic link.
17. BUILD_PLAN Phase 0 inputs + SETUP_CHECKLIST + BUILD_PLAN input summary (Q3): Anthropic key with a Console spend limit moves from "Before Phase 1" to Phase 0 inputs; task 0.8 is tested live (plus a recorded fixture).
18. SPEC 12.2 + SPEC 7 + BUILD_PLAN 1.14 (Q4): two-level state machine. Campaign state: `draft > onboarding > shortlisting > await_g2 > active > closed`, any state to `paused`. Per-company state on `user_companies.status`: `researching > await_g3 > await_g4 > enriching > drafting > await_g5 > sending > tracking > done`, any step to `failed`. Gates 3 to 5 are per user_company (`gates.user_company_id` required for g3 to g5). SPEC 12.3 gate helper and 4.1 table updated to match.
19. SPEC 4.1 stage 6 + A11 + 16 (Q5): 2 to 3 contacts per company; hard cap 45 per cycle (unchanged).
20. SPEC 4.1 / 19 / 8 (Q6): payment happens after Gate 1 and before shortlisting. CV parsing and profile confirmation are free. No active subscription means no campaign start (already SPEC 8 / BUILD_PLAN 0.11). `/onboarding/[step]` order: CV, confirm profile, function, preferences (Gate 1), pay.
21. SPEC 15 + A11 + 19 (Q8): collision fallback. If a contact is blocked by collision control, A11 moves to the next title in the engine stakeholder map. If no contact is available, the company is marked "no contact available this cycle" and the user is offered a replacement company that does not count toward the 15. Both collision rules stay as written. Needs a status value for this on user_companies and a replacement counter in `campaigns.counters_json`.
22. SPEC 7 (Q9): `problem_statements` is a global cache table (server-only, RLS on, no client policies), unique on (company_id, function). Per-user selection lives in `user_problem_fits` (owner-only RLS). Users see statements only through server-side projection. Replace "Global base" with "Global cache".
23. SPEC 6 + BUILD_PLAN 1.5 (Q13): PDF text extraction library is chosen in Phase 1 and logged in DECISIONS.md. Requirements: text-layer PDFs only, scanned PDFs rejected with a clear message, works in the D5 language.
24. START_HERE.md (Q14): paths updated to `~/Projects/project-x` and `~/Projects/_reference`. Applied 2026-10-04 (not SPEC or BUILD_PLAN).

## 10. Questions for Manish
- Q-A1: Which geographies does V1 serve (India only, India + remote global, or global)? This decides whether Naukri and Indeed IN actors port.
- Q-A2: Are you comfortable with third-party actors scraping LinkedIn, Naukri, Indeed and WTTJ listings for paying users, or should V1 prefer ATS feeds (Greenhouse, Lever, Ashby) and use boards as secondary?
- Q-A3: The LinkedIn backup actor pulls company data (`scrapeCompany: True`). Keep (company pages are allowed by SPEC 13) or disable?
- Q-A4: Follow-up timing: Gods-i spec says 2 to 3 days; SPEC has user-confirmed follow-ups with no stated delay. What delays for follow-up 1 and 2?
- Q-A5: Seniority: your prompt penalises CXO roles while your personal floor accepts C-level. Which is right for the Product engine?
- Q-A6: Email verification: is Apollo "verified only" enough, or do you want a second verifier (NeverBounce key exists in Gods-i `.env.example`)?
- Q-A7: Is Gods-i still in daily use for your own search? If yes, real approval/rejection data in its DB could seed engine calibration (with your consent, exported once, not linked at runtime).
- Q-A8: Which items in section 7 marked E do you disagree with before they become DRAFT engine content?
