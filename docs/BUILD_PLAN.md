# BUILD PLAN: Targeted Job Search Agent V1

Read with `docs/SPEC.md` (what) and `CLAUDE.md` (rules). This file is the order of work.

## How this plan runs (AUTOPILOT since 2026-10-04)

- Seven phases: **A, 0, 1, 2, 3, 4, 5**, then an ongoing loop (6). Phase A ran with a human stop and committed locally to `main` (the only exception).
- From Phase 0 on, phases run back to back without waiting for Manish, on one branch `build/v1`, pushed once at the very end. The autopilot rules in CLAUDE.md "Working loop" are authoritative.
- At the end of every phase: run the exit checks. If they pass, write the phase report in PROGRESS.md, tag `phase-<id>-done`, continue. If they fail, fix and re-run up to 3 times, then log the blocker, continue with tasks that do not depend on it, and return later.
- Missing key, account or decision: build on fixtures or mocks, mark `// NEEDS-KEY: <VAR>` or `// DECISION-NEEDED: <q>`, list it under "Needs from Manish", keep going.
- Hard stops only: production, Stripe live mode or real charges, email outside `EMAIL_ALLOWLIST`, deleting data or files outside the repo, a security problem, a SPEC contradiction that changes the data model or money flow.
- Where a phase's "STOP" line below conflicts with these rules, these rules win.

## Definition of done (every task)
1. Code follows CLAUDE.md invariants.
2. Tests written and passing; vendor calls use fixtures.
3. `pnpm verify` green.
4. `.env.example` updated for any new variable.
5. Committed with a conventional message.
6. PROGRESS.md task line ticked.

## Branches and commits
- `main` is protected by convention: Claude Code never commits to it directly after Phase A.
- Autopilot: one branch `build/v1` for Phases 0 to 5. Small commits. Tag `phase-<id>-done` on the last commit of each phase. Push once at the end.

---

## Phase A: Gods-i audit and setup (read-only analysis, no product code)

**Goal:** know exactly what to reuse from Gods-i, what is missing from the SPEC, and confirm the language (D5).

**Inputs from Manish:** Gods-i GitHub URL with latest code pushed; GitHub access via `gh`.

**Tasks**
- [ ] A.1 Initialise this repo: `git init` if needed, commit the kit files (CLAUDE.md, docs/) as the first commit on `main`. Create empty `docs/PROGRESS.md` and `docs/QUESTIONS.md`.
- [ ] A.2 Fresh clone of Gods-i into `../_reference/gods-i` (sibling folder, outside this repo). Never use Manish's working copy. Record the commit SHA audited.
- [ ] A.3 Inventory: language(s), frameworks, folder structure, entry points, dependencies with versions, size (files, LOC), tests present and how to run them.
- [ ] A.4 Run only what is safe: install dependencies and run tests that make no network or paid API calls. If a test needs keys or network, list it and do not run it. Never execute scripts that call Anthropic, Apify, Apollo, Gmail or any paid service.
- [ ] A.5 Map every meaningful component to SPEC sections: model routing, prompts, agent definitions, Apify actor IDs and input configs, job-board parsing, company research, scoring, CV handling, outreach drafting, Langfuse setup, data storage, config, any HITL logic.
- [ ] A.6 Extract founder learnings: rules, heuristics, guardrails, prompt instructions and checklists in Gods-i that reflect Manish's manual job search. These are candidate content for `engines/product` and `engines/bd`. List each with path and a one-line summary. Do not copy them into engines yet.
- [ ] A.7 Find unknowns: things Gods-i does that the SPEC does not mention. For each: what it does, whether V1 needs it, recommendation.
- [ ] A.8 Risk scan: single-user assumptions (hardcoded IDs, local files, no tenancy); secrets in code or git history (report file and commit only, never print values); any LinkedIn profile scraping; licence issues in dependencies; actors or endpoints whose terms look risky.
- [ ] A.9 D5 recommendation: TypeScript end to end (SPEC default) vs Python backend variant. Base it on where the reusable value sits and the porting cost. If recommending Python, list exactly which SPEC sections change.
- [ ] A.10 Write `docs/GODS_I_AUDIT.md` using the template below.
- [ ] A.11 Propose edits to SPEC and BUILD_PLAN as a list in the audit (section 9). Do not edit SPEC or BUILD_PLAN yet.

**GODS_I_AUDIT.md template**
```
# Gods-i audit (commit <sha>, <date>)
1. Summary (max 6 lines): stack, maturity, overall reuse verdict, D5 recommendation
2. Inventory (table: area | path | tech | notes)
3. Reuse matrix (table: component | path | what it does | verdict: PORT AS-IS / PORT WITH CHANGES / REWRITE / DROP | reason | SPEC section | effort S/M/L)
4. Unknowns: in Gods-i, not in SPEC (table: item | path | what it does | needed in V1? | recommendation)
5. Not needed for V1 (list with reason)
6. Risks found (table: risk | evidence path/commit | severity | fix)
7. Founder learnings to migrate into engines (table: rule or heuristic | path | target engine section)
8. Tests: what ran, results (quote real output), what was skipped and why
9. Proposed changes to SPEC / BUILD_PLAN
10. Questions for Manish
```

**Exit checks**
- `docs/GODS_I_AUDIT.md` exists and every template section is filled (write "none found" where empty).
- `git -C ../_reference/gods-i status --porcelain` prints nothing (reference untouched).
- No product code written.

**STOP.** Manish reviews the audit, answers questions, confirms D5 and approves SPEC edits.

---

## Phase 0: Foundations

**Goal:** a deployable skeleton where a user can sign up and pay in test mode, data is isolated per user, and a workflow can pause at a gate and resume.

**Inputs from Manish (see SETUP_CHECKLIST.md):** GitHub remote; Supabase staging project keys; Docker running for local Supabase; Trigger.dev project and keys; Anthropic API key with a Console spend limit (moved from Phase 1, D3b/Q3); Stripe test keys and a $99/month test price; Sentry DSN; Langfuse keys; optional n8n webhook URL. Under autopilot, missing keys are replaced by fixtures and marked `// NEEDS-KEY`.

**Start of phase:** Phase A committed locally to `main`. Under autopilot the GitHub remote is added and `build/v1` is pushed once at the end of the build (D32).

**Tasks**
- [ ] 0.1 Monorepo per SPEC 5.3: pnpm workspaces, TypeScript strict, Node 24 LTS pinned in `.nvmrc` and `engines`, `PRODUCT_NAME` config value, ESLint, Prettier, Vitest. Scripts: `dev`, `build`, `typecheck`, `lint`, `test`, `test:rls`, `evals`, `verify` (typecheck + lint + test + test:rls).
- [ ] 0.2 GitHub Actions: run `pnpm verify` on every PR (RLS tests against Supabase local in CI if feasible; otherwise against a staging branch DB; log the choice in DECISIONS.md).
- [ ] 0.3 `packages/core/env.ts`: zod-validated env for web and workers; fail fast on missing vars. Complete `.env.example`.
- [ ] 0.4 Supabase: `supabase init`; migrations for every table in SPEC 7 with constraints and indexes; RLS policies; storage buckets; dev-only seed script. Generate DB types into `packages/schemas`.
- [ ] 0.5 RLS tests in `supabase/tests`: user B gets zero rows from every per-user table owned by user A; anon gets nothing; global cache tables return nothing to clients.
- [ ] 0.6 Auth: email magic link only (Google sign-in moves to task 2.11, D22); profile row created on first sign-in; `role` column with admin check helper (server side). Since 2026-11-23 sign-in is Google, or email and password, with no link (D239).
- [ ] 0.7 Integration adapter base in `packages/integrations/base`: retries with exponential backoff and jitter, error classification (retryable, terminal), rate limiter, fixture mode (`FIXTURE_MODE=record|replay|off`), cost logging to usage_ledger.
- [ ] 0.8 Claude adapter: one structured-output call using a zod-generated schema, Langfuse trace, cost computed from the model price table in config. Read the current Anthropic docs first, including the models and pricing pages; fill `config/models.ts` (Small = Haiku 4.5, Mid = latest Sonnet, Top = latest Opus; no Fable) with doc URL and access date (D19). Tested live when `ANTHROPIC_API_KEY` is set, plus a recorded fixture.
- [ ] 0.9 Sentry in web and workers.
- [ ] 0.10 Trigger.dev: project config, queues from SPEC 12.4 defined, `gate()` helper per SPEC 12.3 (read current v4 docs first), a test workflow that pauses at a gate, and `POST /api/gates/:gateId/decision` that completes the token.
- [ ] 0.11 Stripe test mode: Checkout session for the $99 price, Customer Portal link, webhook handler with signature check and processed_events dedupe, subscriptions table sync, access gate (no active subscription means no campaign start).
- [ ] 0.12 Marketing and legal shell: `/`, `/pricing`, `/terms`, `/privacy` with placeholder copy marked `DRAFT: needs founder/legal copy`. Terms must include "no placement or interview guarantee". These pages are needed for Google verification.
- [ ] 0.13 `/admin` shell behind admin role.
- [ ] 0.14 Ops alert helper: posts to `N8N_ALERT_WEBHOOK_URL`; no-op with a log line if unset.

**Exit checks**
- `pnpm verify` green locally and in CI.
- RLS isolation tests pass.
- Integration test: sign up, Stripe test checkout, webhook marks subscription active.
- Integration test: workflow pauses at gate, API route completes it, workflow resumes.
- Sentry receives a test error; Langfuse receives a test trace (paste evidence in report).

**STOP.** Manish deploys to Vercel staging, connects the domain when decided (D7), and submits Google OAuth verification once legal pages are live.

---

## Phase 1: Engine and agents, headless

**Goal:** the full pipeline runs end to end for one user from the admin console, with real outputs good enough to show a paying user.

**Inputs from Manish:** Anthropic API key with a spend limit; Apify token; Apollo API key (plan with API access, terms confirmed); his own CV; answers to `engines/product/INTERVIEW.md` (can arrive during the phase; build with DRAFT content until then).

**Tasks**
- [ ] 1.1 Engine package format: zod schema for engine.yaml (SPEC 10.2), loader with validation (weights sum to 1.0), version registry in `engine_versions`, campaign pinning.
- [ ] 1.2 `engines/product`: engine.yaml (status: draft), templates, `INTERVIEW.md` (SPEC 10.4), CHANGELOG. Seed DRAFT content from the founder learnings found in Phase A, each marked with its Gods-i source path. Same skeleton for `engines/bd` (content left as DRAFT). Seed list: docs/GODS_I_AUDIT.md section 7 (engine-level rows only; personal rows become example user preferences in eval fixtures, never engine content). INTERVIEW.md adds outreach tone and banned phrases (none exist in Gods-i).
- [ ] 1.3 Agent framework in `packages/agents`: contract (SPEC 9.1), budget enforcement, prompt versioning, structured outputs via the Claude adapter, critic hook.
- [ ] 1.4 Cost control: usage_ledger writes on every vendor call; per-campaign budget check before each LLM step (pause at 100%, stop at 150%); `DEV_MAX_LLM_USD` guard for dev and staging runs.
- [ ] 1.5 CV ingest + A1 Profile Parser: PDF and DOCX text extraction (choose the PDF library and log it in DECISIONS: text-layer only, scanned PDFs rejected with a clear message), canonical CV JSON per SPEC 7 (stable bullet ids, category, metrics, evidence, ats_keywords, weight) and extracted facts.
- [ ] 1.6 A2 Preference Compiler.
- [ ] 1.7 A3 Company Scout, A4 Signal Analyst, A5 Fit Scorer; deterministic prefilter (SPEC 9.2a, ported Gods-i rules); scoring math in `packages/core` (code applies weights); borderline escalation; calibrated thresholds; shortlist of top 15 after hard filters; geography from target markets; global companies and company_signals cache.
- [ ] 1.8 A6 Research Analyst with citations; brief cached 14 days; claims without source_url and observed_at dropped.
- [ ] 1.9 A7 Problem Finder; A8 Assignment Writer; assignment PDF render.
- [ ] 1.10 ATS detection from careers page; Greenhouse, Lever, Ashby adapters (keyless public endpoints, read each vendor's docs first); careers-page fallback; Apify fallback (Indeed, Google Jobs, Naukri; primary/backup, canary, daily caps; no LinkedIn actors); A9 Role Matcher with prefilter + escalation; roles cache with dedup hash (ported gods-i:tasks/hashing.py).
- [ ] 1.11 A10 CV Tailor + fact-lock validator in `packages/core` + PDF and DOCX render. Adversarial tests: invented metric, invented employer, changed dates, inflated title must all fail.
- [ ] 1.12 A11 Stakeholder Mapper with Apollo (read current Apollo docs; verified emails only); 2 to 3 contacts per company, cap 45 per cycle (changed by D119: up to 2 per company, cap 30); collision control with next-title fallback, `no_contact_available` status and replacement-company offer (D20); contacts cache 90 days.
- [ ] 1.13 A12 Outreach Writer (email + 2 follow-ups, opt-out line); A13 Critic on every draft.
- [ ] 1.14 Campaign workflow: all stages and gates wired per SPEC 12; company pipeline child runs with user_id concurrency key; two-level state machine (campaigns.state and user_companies.status, D16); Gates 3 to 5 per user_company.
- [ ] 1.15 Admin console: start a campaign for any user, view each stage's output with sources, decide gates on the user's behalf, edit drafts (override), retry failed steps, see cost per campaign.
- [ ] 1.16 Eval runner: `pnpm evals --function product` over `engines/product/evals/v1` (create 10 synthetic profiles marked DRAFT for Manish to replace or approve); automated checks (hard filters respected, citations present, fact-lock passes, word limits); a markdown report with outputs laid out for blind rating; a CSV for practitioner scores. Include a calibration mode (A/B two prompt or engine versions over cached inputs, idea from gods-i:scripts/calibration_filter_run.py).
- [ ] 1.17 Record fixtures from one live run so CI and later phases replay without spend.

**Exit checks**
- One live headless run on Manish's profile: 15-company shortlist with fit breakdowns and sourced signals, briefs, 3 problems per company, assignments (PDF), matched roles, tailored CVs (PDF + DOCX), contacts, email drafts with follow-ups. Paste summary counts and 2 sample outputs in the report.
- Every research claim has source_url and observed_at (automated check over the run).
- Fact-lock adversarial tests pass.
- Measured cost of the run vs the $30 budget, broken down by vendor.
- Eval report generated.

**STOP.** Manish rates outputs (target: 7/10 or better on 80% of items) and fills or corrects engine content.

---

## Phase 2: Concierge launch (start charging)

**Goal:** real users can pay, approve at all 5 gates in the browser, and send outreach themselves (copy-to-send). Founder QA sits in front of every user-facing draft.

**Inputs from Manish:** product name and domain (D7); final Terms and Privacy copy; Resend key and verified sending domain; Stripe live keys when ready to charge.

**Tasks**
- [ ] 2.1 User-facing gate pages, functional and mobile-friendly (shadcn defaults are fine): onboarding (Gate 1), shortlist with reject reason chips (Gate 2), company workspace with problem choice and assignment edit (Gate 3), roles and CV approval (Gate 4), outreach queue (Gate 5).
- [ ] 2.2 Concierge flag per user: drafts land in the admin QA queue first; admin releases them to the user.
- [ ] 2.3 Copy-to-send: copy subject and body, download assignment PDF, "Mark as sent" (writes sent_at, contact_touches).
- [ ] 2.4 Collision control and suppression enforced when drafting contacts (SPEC 15).
- [ ] 2.5 Reply capture and follow-up pre-confirmation in the pipeline screen; follow-up drafts shown for manual send.
- [ ] 2.6 Resend: gate-ready emails, daily digest, gate reminders and timeouts per SPEC 4.2.
- [ ] 2.7 Minimal dashboard: cycle usage, pending gates, reply rate with completeness.
- [ ] 2.8 Billing: live/test switch by env; cancel flow with reason captured to events.
- [ ] 2.9 Playwright e2e: sign up, pay (test), Gates 1 to 5, mark sent, mark reply.
- [ ] 2.10 Mini load test: 10 synthetic users through a full cycle with fixtures; record SLO results.
- [ ] 2.11 Google sign-in through Supabase Auth (needs `Google OAuth client for Supabase Auth`, D22). Under autopilot: built and marked NEEDS-KEY until the client exists.

**Exit checks**
- e2e passes on staging.
- Concierge hold verified: a user never sees a draft before admin release.
- Mini load test: no lost runs, no cross-user data, gate resume under 10 minutes.

**STOP.** Manish onboards and charges the first users while Phase 3 continues.

---

## Phase 3: Self-serve product

**Goal:** a user can go from sign-up to Gate 5 without founder help, and the experience feels finished.

**Tasks**
- [ ] 3.1 Onboarding wizard polish: parsed profile editing, function picker (released engines only), preferences, progress saving.
- [ ] 3.2 Shortlist cards: fit breakdown per criterion, top 3 signals with source and date, one-line "why you", batch approve.
- [ ] 3.3 Tiptap editors for assignments and emails; every edit saved as a diff for the feedback loop.
- [ ] 3.4 CV diff view with fact-lock markers.
- [ ] 3.5 Per-company stage tracker and live status (Trigger.dev Realtime per current docs, or 10-second polling fallback).
- [ ] 3.6 "Defend it" checklist on each assignment.
- [ ] 3.7 Settings: preferences, billing portal, data export, account deletion (completes within 7 days).
- [ ] 3.8 Empty, loading, error and retrying states everywhere; mobile QA on gates.
- [ ] 3.9 Events instrumentation for every metric in SPEC 18.
- [ ] 3.10 Application status per role in /app/pipeline (applied, interviewing, offer, not pursuing, rejected) (D29).

**Exit checks**
- e2e: full self-serve cycle with concierge flag off.
- Lighthouse mobile LCP measured on key pages (report the number against the 2.5s target).
- Export and deletion tested.

**STOP.**

---

## Phase 4: Automated outreach (Gmail send-only)

**Post-v1 (D133).** v1 is copy-and-send from the user's own email after Manish's review. Nothing in this phase is a v1 gap.

**Goal:** approved emails send from the user's own Gmail, spaced and capped, with zero duplicates.

**Inputs from Manish:** Google Cloud OAuth client with consent screen requesting `gmail.send` only; verification status; allowlisted test mailboxes.

**Tasks**
- [ ] 4.1 OAuth connect flow (`gmail.send` only), refresh token stored in Supabase Vault, mailbox status tracking. Read current Google docs first.
- [ ] 4.2 Send queue per mailbox: concurrency 1, daily cap 10, spaced across the recipient's business hours (timezone from company HQ, fallback to user's timezone).
- [ ] 4.3 Idempotent sends keyed `send:{message_id}`; assignment PDF attached; opt-out line.
- [ ] 4.4 Follow-ups in the same thread (verify the Gmail approach in docs before building); follow-ups send only after the user's "no reply yet" confirmation; cancelled on reply mark.
- [ ] 4.5 401 handling: pause that mailbox, email a reconnect link, keep drafts.
- [ ] 4.6 Global "pause all sends" admin switch; bounce marking adds to suppression.
- [ ] 4.7 Copy-to-send remains available per user as a fallback.
- [ ] 4.8 `EMAIL_ALLOWLIST` enforced outside production (test proves non-allowlisted addresses are skipped).

**Exit checks**
- 20 real sends from Manish's mailbox to allowlisted addresses on staging.
- Forced-retry test: zero duplicate sends.
- Revoked-token test: sends pause, user notified.

**STOP.**

---

## Phase 5: Hardening for 100 users

**Goal:** prove the system holds 100 concurrent users.

**Tasks**
- [ ] 5.1 Load test: 100 synthetic users (10 with live Claude calls under a spend cap, 90 on fixtures with realistic latency), full cycle, Gmail to a sink.
- [ ] 5.2 Tune queue limits one variable at a time; record each run in PROGRESS.md.
- [ ] 5.3 Alerts from SPEC 17 wired to n8n/Slack; test each fires.
- [ ] 5.4 Runbooks in `docs/runbooks/` (SPEC 17 list).
- [ ] 5.5 Reconcile usage_ledger against vendor dashboards for the load test window.
- [ ] 5.6 Security pass: RLS review, secret scan of repo history, dependency audit, admin route checks.
- [ ] 5.7 Backup and restore drill on staging.
- [ ] 5.8 BD engine release: superseded. The B2C BD/category engine stays draft and hidden (D93); launch engine is PMM in US B2B SaaS, BD later (D143) (see Launch segment).

**Exit checks**
- Load test meets every SLO in SPEC 2: zero lost runs, zero duplicate sends, no cross-user access, cost per live user within budget.
- Every alert fired once in test.

**STOP.** Production launch is Manish's call.

---

## v1 critical path (2026-10-14 audit; D131 to D134; PMM only per D143)

**Goal:** one paying PMM user from landing page to delivered briefs in production. Evidence and effort per item: `docs/audits/2026-10-14-v1-audit.md`. **M** = only Manish can do it (production deploys, migrations, keys, brand, content, paid runs). **C** = Claude Code. "after X" means blocked by X. Gmail send is post-v1 (D133).

**Infra (M, runs in parallel with the code)**
- [x] I1 M: APP_ENV decided (D137): preview for the test-key deploy, staging before the first deployed PMM run.
- [x] I2 (done 2026-10-26: project-x-staging, jhgplzqribwkdljmieli; 27 migrations on 2026-11-21) M: hosted Supabase staging project (new, never Gods-i): migrations, buckets, auth URLs. After C1. 2026-10-20 (D159, D160): Claude Code creates project-x-staging (Free plan, us-east-1) once the overdue invoices on the minimanishtic organization are settled; creation was refused until then.
- [x] I3 (done 2026-10-26: https://project-x-staging-rose.vercel.app and the Trigger.dev worker; redeployed 2026-11-21, D226) M: Vercel project and env vars; Trigger.dev project and deploy. After I1, I2, C1, C2. 2026-10-20 (D159): Claude Code creates the Vercel project and copies the keys from .env.local; Manish logs in to the Trigger.dev CLI (`npx trigger.dev@latest login`) and creates the project, Claude Code deploys. build/v1 is on GitHub.
- [ ] I4 M+C: D130 steps 2 to 4 (test-key deploy, checks, test-mode webhook). After I3. Cancel `sub_TnMqF1Gs3HK6Q7` by 16 Oct.
- [ ] I5 M: brand and domain (D7, Q41). Gates I6, I7, I9, and Gate 5 for real users: the first email links to the brief page /b/<token>, which needs a live domain (D169). V8 may use the Vercel domain.
- [ ] I6 M: Resend domain and Supabase Auth SMTP. After I5. Until this is done, sign-in links go out through Supabase's built-in sender, which allows about 2 emails an hour for the whole project (https://supabase.com/docs/guides/auth/rate-limits); on 2026-11-20 two links used the allowance and the next three requests were refused. This is a gate for the first real user, not only for outreach email. Since D239 (2026-11-23) sign-in sends no email except the one that sets a new password, so the limit now only touches "Forgot password?".
- [ ] I7 M: final legal copy (terms, privacy, refunds). After C10, I5.
- [ ] I8 M: Sentry and Langfuse accounts; Apollo plan check (people search and enrichment).
- [ ] I9 M: production Supabase project, APP_ENV=production, live Razorpay keys, live webhook on the custom domain (D130 step 7). After I5, I6, I7, V9.
- [ ] I10 M: successful renewal verified (Q42, D130 step 5) before the first customer's first renewal date.

**Code (C; each with tests and pnpm verify). Order (D136): C1, C5, then C2 onward.**
- [x] C1 Deployed env check: add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_APP_URL; refuse a deployed preview unless FIXTURE_MODE=off (D137). Done 2026-10-20: any APP_ENV other than local needs FIXTURE_MODE=off and both URLs set and not localhost (packages/core/src/env.ts).
- [x] C2 Engines in deployed workers (D140): try Trigger.dev's additionalFiles extension for ../engines and prove it with a local trigger build; if it cannot reach ../engines, bundle the engine YAML into the worker code. Plus an engine release step (register plus release a version; production pins released only). Built 2026-10-20 (D148): engines bundled into the code (`pnpm engines:bundle`, drift test), admin release page /admin/engines. Q49 resolved by option (a): Manish reviewed every checklist item at /admin/engines/review (D149 to D154); PMM 0.5.4 has no DRAFT items on the release checklist, so the release button now works.
- [x] C3 PMM function: migration for `pmm`, `/api/profile`, onboarding function from the source page, PMM lanes; hide product, B2C BD and India (S.4, S.5). Onboarding order: sign in, pay, CV (D139). Done 2026-10-23 (D162): function fixed to pmm, lanes from the engine, US only, pay before CV with a 402 guard on CV upload and parse; migration applied locally only.
- [ ] C4 Landing page `/pmm` (level line, "Start for $99/month" to checkout), built as a template so a later function page reuses it; source page on the subscription (Razorpay notes plus `subscriptions.source_page`) and a first-party click counter, kept so a second page can be compared later (D131). No `/bd` page (D143).
- [x] C5 Concierge hold: no user emails while drafts are held; "ready" email on release; hold status label; admin brief edit. Done 2026-10-20: gates.ready_at (null while held) gates the gate-ready email, reminders and digest; release starts the drafts-ready email; "With our team" status; admin edits a held brief as a new held version. Open: Q47 (7-day gate timeout during the hold).
- [ ] C6 Copy-and-send: follow-up copy buttons and "I sent it"; follow-up due dates from the sent date; "tracking" only after sending; hide Gmail statuses and the send cron (D133).
- [ ] C7 Status visibility: retrying and queued states; auto-refresh while any run is active.
- [ ] C8 A1 CV-parse false positives (glued PDF text, curly quotes).
- [x] C9 `live-run --engine pmm`; fictional senior PMM CV and preferences in `fixtures/cv/` (Manish reviews the CV first). Built 2026-10-23: `--engine` (default pmm); fixtures/cv/pmm-senior.txt (reviewed source), .pdf (`pnpm cv:pdf`, no hyphenation), pmm-preferences.json; demo dry run test. Manish approved the CV on 2026-10-23 (D163).
- [ ] C10 Refund and cancellation page draft; refresh `docs/SETUP_CHECKLIST.md` (still says Stripe).
- [x] C11 Pipeline review fixes (2026-10-24, D164 to D168): role check in the shortlist with "Open role" / "No role yet" at Gate 2 (D164); one review queue, Gate 1 and 2 ready emails only, one 24-hour reminder per user, digest kept (D165); effort scoreboard, replies as a count (D166); "never sends outreach" copy and Gmail connect behind GMAIL_SEND_ENABLED (D167); follow-up due dates from "I sent it" (D168). Done 2026-10-24: pnpm verify 281 unit and 186 integration passed; e2e 1 passed. Migration 20261024000000 applied locally only. Not measured: extra job-board cost of the shortlist role check (up to 2 Apify searches per company with no feed or careers match). Title words are still the lane names, so "Demand Gen Manager" is missed (Q16).

**Validation (M decides)**
- [x] V8 (done: briefs for Rillet and Mixpanel on 2026-10-30, $11.54; people and messages through Gate 5 on 2026-11-20, $0.48) First live PMM run on the fictional CV (about $6 to $8, cap $10; not verified). After C9 and Manish's yes on the cost.
- [ ] V9 Manish reviews the run and says yes to release PMM (0.5.4 or later). After V8, C2.
- [ ] V10 Staging end-to-end on the deployed app with the fictional user: landing, pay (test), CV, shortlist, research, review, release, copy and send, cancel. After I4, C3 to C7, V9. D229 (2026-11-21): runs on the Vercel staging address before I5, I6 and I8, with the limits listed there (it was ordered after them because APP_ENV=staging needs all 17 keys).
- [ ] V11 First paying PMM user. After V10, I9, I5 (D169).

**LinkedIn contacts without Apollo (D208, D211; unblocks V8). One commit per task, tests first, `pnpm verify` before each commit.**
- [x] L1 Schema and migration (done 2026-11-20): `contacts.linkedin_url`; `outreach_messages.channel` (email or linkedin); suppression by profile link; `pnpm db:types`.
- [x] L2 Collision control by channel (done 2026-11-20) (`packages/core` `pickContacts`): LinkedIn candidates need no email; suppression and touches keyed on the profile link.
- [x] L3 People (done 2026-11-20): research saves the people it finds to `contacts` (source linkedin); a people-only lookup for companies with none saved (`trigger/src/research`).
- [x] L4 Engine and agents (done 2026-11-20): optional `linkedin_outreach` block in the engine schema; PMM rules and template (DRAFT marks, KB §Q12), engine version bump; A18 LinkedIn writer with code checks; A13 `linkedin` rubric. Also `pnpm evals`.
- [x] L5 Contacts stage for LinkedIn (done 2026-11-20) (`trigger/src/stages`): rank with A11, pick one lead and one recruiter, list the others.
- [x] L6 Workflow (done 2026-11-20): `CONTACTS_SOURCE`; LinkedIn drafting with the critic; the Gmail sender ignores LinkedIn rows; follow-up timing by channel.
- [x] L7 Resume at the contacts step (done 2026-11-20) when the roles gate is closed.
- [x] L8 Web (done 2026-11-20; the screens have no automated test, as with the other pages, and are checked on staging in L9): Gate 5 screen for LinkedIn messages (copy, open profile, mark as sent, character limits on edits, other people with links, free-account note hint).
- [x] L9 Staging (done 2026-11-20): migration applied; Vercel and Trigger.dev worker deployed (20261120.3); diagnostic 13 of 13 after Manish replaced the Apify and Claude keys (Q61); Rillet and Mixpanel restarted at the contacts step and now wait at Gate 5 with LinkedIn drafts (Rillet: 1 recruiter; Mixpanel: 1 lead and 1 recruiter). Spend $0.48 (Claude $0.26, Apify $0.22). Not done: the Gate 5 and pipeline screens have not been looked at on staging; that is Manish's review as the V8 test user (V9).

**Audit fixes before any paying user (docs/audits/2026-11-20-codebase-audit.md; order needs Manish's go, Q65). Tests first, as for every task.**
- [x] H1 (done 2026-11-21, D218) Truth guardrails: CV fact lock holes (A1), brief quotes checked against the source (A2), code-check failures never released (A3), failed or skipped sources never recorded as "nothing found" (O1), no links in brief sections (A7).
- [x] H2 (done 2026-11-21, D219; the admin metrics page still loads its non-money tables whole) Money: no second subscription (W1), payment events not lost plus a daily reconcile (I5), Apify run not started twice (I1), spend summed in SQL (I2, W8), CV parse cap (W3), cycle counters (P4).
- [x] H3 (done 2026-11-21, D220, D221; two parts moved to H5 because they need its checkpoints: an admin "resume" for a failed or paused cycle (P5), and showing "queued" and "retrying" (W7)) The user's work: Gate 3 and Gate 4 honoured (P1), approved or sent messages never overwritten (P7), cycle start atomic and recoverable (W2), a failed campaign has a state and a way out (P5), honest statuses (W7).
- [x] H4 (done 2026-11-21, D222; from D1 a sweeper for messages stuck in `sending` is left for when email sending returns) Loud failures: `must()` wrapper and lint rule (D1, P6, W6), role search attempts and errors (O2), errors captured in web routes (O8).
- [x] H5 (done 2026-11-21, D223, with the admin resume from P5; "queued" and "retrying" on screen from W7 is still open) Replay safety: a checkpoint per stage, `runCompanyPipeline` cut into stage functions (P2, P3). Check Trigger.dev's retry behaviour in its docs first.
- [x] H6 (done 2026-11-21, D224; copies in Langfuse and Sentry are not covered) Account deletion removes the CV and drafts (D2, P10).
- [x] H7 (done 2026-11-21, D225, D226: pushed on Manish's go, CI green on 58197eb, and that commit is what staging runs) M+C: push `build/v1` so CI runs on what is deployed; deploy scripts checked in; rollback steps written (O9).

**After the first paying user (spec first, Q24):** rolling replacement; connection-note and post-idea drafts; next action per company; weekly scoreboard.

**BD track: deferred until PMM shows early product-market fit (D143). Not on the v1 critical path.**
- [ ] B1 (deferred, D143) M: BD playbook research saved in `docs/research/bd-playbook-research.md` (2026-10-14); Manish adds his review notes in its last section.
- [ ] B2 (deferred, D143) C: `git mv engines/bd engines/bd_b2c`, archived and never selectable in production (D138).
- [ ] B3 (deferred, D143) C: build `engines/bd/` with the PMM engine's structure; proof of work one page of about 450 words, longer brief only after a reply (D141). After B1 (review notes in), B2.
- [ ] B4 (deferred, D143) C: BD fixture run (evals plus a workflow fixture run). After B3. Then the BD page goes live (C4).

## Launch segment: PMM, US B2B SaaS (D93, D99, D143; each task needs Manish's go)

**Goal:** sell the PMM offer to US B2B SaaS job seekers (manager to director) until it shows early product-market fit. The PMM vs BD side-by-side test was dropped (D143, Q22 closed).

**Tasks (not yet specced or approved; order to be confirmed)**
- [ ] S.1 PMM engine (`engines/pmm`, draft 0.3.0) runs v1 on the research playbook (D134). Expert answers tune it after launch; they do not gate it. Gate: Manish's yes on the cost of the first live run, then his yes to release (v1 critical path V8, V9).
- [ ] S.2 (deferred, D143) Business development engine (`engines/bd/`, same structure as `engines/pmm/`; D131, D132) from BD playbook research by Claude.ai, reviewed by Manish. Gates the BD page (v1 critical path, BD track).
- [x] S.3 Razorpay subscription billing replacing Stripe (D98, D122 to D127). Verified in test mode on 2026-10-13 except a successful renewal (Q42, Razorpay ticket 21372582). Summary: docs/billing/razorpay-s3.md.
  **S.3 launch critical path (D130, supersedes the order in D128).** Each step is blocked until the ones before it are done:
  1. [x] **a) Webhook built for the 5-second limit (D129):** the route only verifies the signature and starts the `razorpay-event` Trigger.dev run (idempotency key `razorpay:{event_id}`, global scope); processing, with a time limit on every Razorpay call and Trigger.dev retries, runs in the task. Built 2026-10-14; local check 5/5.
  2. [ ] **Test-key deploy** to the project's `<project>.vercel.app` production domain (Manish deploys; runbook docs/runbooks/vercel-test-deploy.md). Brand does not block it.
  3. [ ] **Checks on the deploy:** one unauthenticated request returns 400, not Vercel's login (Standard Protection); then `pnpm webhook:timing` 20 signed requests warm and 20 after 15+ minutes idle, including the Trigger.dev start: all start a run, max < 5 s, p95 < 2 s.
  4. [ ] **c) Point the test-mode webhook at the deployed URL** (new secret) and re-enable it if Razorpay disabled it. Not before step 2: earlier it would point at a dead tunnel.
  5. [ ] **d) Successful renewal verified (Q42)** against the deployed test-mode webhook, once Razorpay answers ticket 21372582. Deadline: before the first live customer's first renewal date.
  6. [ ] **e) Brand decision (Q41, D7):** gates only the custom domain and any live payment.
  7. [ ] **b) Live-mode webhook** on the custom production domain (never a preview URL), separate from the test-mode one, with its own secret; live keys. After step 6.
- [x] S.4 US only (D99): hide India paths in the product (markets, Naukri, India send windows) without deleting the code. Done 2026-10-23 (D162): no market choice or INR in onboarding; the API refuses IN.
- [x] S.5 Function picker: offer only the PMM engine; product management and B2C BD/category hidden (D93, D143). Done 2026-10-23 (D162): OfferedFunction is pmm only.
- [ ] S.6 Planned features from BRIEF (rolling replacement, status and next action, weekly scoreboard, connection-note and post-idea drafts): spec first (Q24).

---

## Phase 6: Ongoing loop (after launch)
- Weekly: review rejection clusters, edit diffs, reply rates by template and angle; ship one engine change at a time behind evals.
- Monthly: practitioner blind review of 20 outputs per function; business review (activation, churn reasons, margin).
- New function checklist: 3 practitioner interviews, engine.yaml, 2 templates, 10-profile eval set, passing score, stakeholder titles checked against Apollo.

---

## Inputs from Manish by phase (summary)

| Phase | Needed |
|---|---|
| A | Gods-i repo URL, latest code pushed |
| 0 | GitHub remote, Supabase staging, Docker, Trigger.dev, Anthropic key + spend limit, Stripe test + price, Sentry, Langfuse, n8n URL (optional) |
| 1 | Apify token, Apollo key + terms check, his CV, INTERVIEW.md answers |
| 2 | Name + domain (D7), final legal copy, Resend + DNS, Google OAuth client for Supabase Auth, Stripe live keys |
| 3 | Feedback on UX from first users |
| 4 | Google OAuth client (`gmail.send`), verification status, test mailboxes |
| 5 | Approval for live-call spend in load test |
| Launch segment (PMM) | consented practitioner CV (Q21, not a v1 gate), Razorpay account and billing spec (D98); expert answers tune engines after launch (D134) |
