# PROGRESS

Task status per phase and phase reports. Newest report at the bottom.

## Phase A tasks
- [x] A.1 Initialise repo, commit kit, create PROGRESS.md and QUESTIONS.md
- [x] A.2 Fresh clone of Gods-i into ../_reference/gods-i, record SHA (95ecec85c2aa54775da7dc25e3c02e7fa15f3d58)
- [x] A.3 Inventory
- [x] A.4 Run safe tests only
- [x] A.5 Map components to SPEC
- [x] A.6 Extract founder learnings
- [x] A.7 Unknowns
- [x] A.8 Risk scan
- [x] A.9 D5 recommendation
- [x] A.10 Write docs/GODS_I_AUDIT.md
- [x] A.11 Proposed SPEC/BUILD_PLAN edits (audit section 9)

## Phase A report: 2026-10-04
Status: complete
Built:
- Repo initialised on `main` with the kit, `.gitignore` (`.env*` ignored except `.env.example`), `docs/PROGRESS.md`, `docs/QUESTIONS.md` (commit 2e75453).
- Fresh clone of Gods-i at `../_reference/gods-i`, commit 95ecec85c2aa54775da7dc25e3c02e7fa15f3d58.
- Approved local extras copied to `../_reference/gods-i-local-extras/` (`config/preferences 5.59.52 PM.yaml`, `docs/superpowers/`); secret scan found no secrets (one false positive, a variable name).
- `docs/GODS_I_AUDIT.md`: all 10 template sections filled.
Exit checks:
- Audit sections: `grep -nE "^## [0-9]+\." docs/GODS_I_AUDIT.md` lists sections 1 to 10.
- Reference untouched: `git -C ../_reference/gods-i status --porcelain` printed nothing (exit 0).
- No product code: `git ls-files` shows only kit files and docs (.claude/settings.json, .env.example, .gitignore, CLAUDE.md, KICKOFF_PROMPT.md, START_HERE.md, docs/*.md).
- Gods-i offline tests (scratchpad copy, keys unset, network blocked): `2 failed, 398 passed, 5 skipped, 1 warning in 41.35s`; both failures need a DB (details in audit section 8).
Deviations from SPEC/PLAN:
- Phase A stays local on `main`: no remote exists, so no branch push or PR (QUESTIONS Q10). Not yet logged in DECISIONS.md pending your answer.
- KICKOFF_PROMPT.md and START_HERE.md were committed with the kit (you asked to commit the kit in A.1).
Open questions: QUESTIONS.md Q1 to Q12 (Q11 = audit section 10, Q12 = approve audit section 9 edits).
Cost so far: $0 LLM and vendor spend in dev/staging (no product API calls; Gods-i tests ran offline).
Needs from Manish before next phase:
- Decisions: D5 (recommendation: TypeScript), which section 9 edits to apply, answers to Q1 to Q12.
- Machine: start Docker Desktop; install Stripe CLI; upgrade Supabase CLI (2.90.0 installed, 2.119.0 available); move to Node 24 LTS (20.20.2 installed; pinned via .nvmrc and package.json engines in Phase 0).
- Accounts and keys (SETUP_CHECKLIST "During Phase A"): empty private GitHub repo for project-x (added as origin); Supabase staging project (URL, publishable key, secret key, DB connection string); Trigger.dev project (ref, dev/staging secret keys); Stripe test mode product + $99/month price (price ID, test keys); Sentry Next.js project DSN; Langfuse project (public key, secret key, host); optional n8n webhook URL.
- If Q2 = yes: Google OAuth client for Supabase Google sign-in.

## Autopilot log
- 2026-10-04: Autopilot approved (D33). Branch `build/v1`. Phase A decisions applied (commit 9d805a8). Node 24.21.0 installed via nvm; Docker running.

## Phase 0 tasks
- [x] 0.1 Monorepo (pnpm, TS strict, Node 24, PRODUCT_NAME, ESLint, Prettier, Vitest, scripts)
- [x] 0.2 GitHub Actions CI (pnpm verify)
- [x] 0.3 packages/core env.ts (zod env, fail fast), .env.example complete
- [x] 0.4 Supabase init, migrations (SPEC 7), RLS, buckets, dev seed, DB types
- [x] 0.5 RLS tests
- [x] 0.6 Auth: magic link, profile on first sign-in, admin helper
- [x] 0.7 Integration adapter base (retries, classification, rate limiter, fixture mode, cost logging)
- [x] 0.8 Claude adapter (structured output, Langfuse trace, cost from config/models.ts)
- [x] 0.9 Sentry in web and workers (with redaction)
- [x] 0.10 Trigger.dev config, queues, gate() helper, test workflow, gate decision route
- [x] 0.11 Stripe test mode: checkout, portal, webhook, subscription sync, access gate
- [x] 0.12 Marketing and legal shell pages
- [x] 0.13 /admin shell behind admin role
- [x] 0.14 Ops alert helper (n8n webhook)

## Phase 0 report: 2026-10-04
Status: complete (live-service checks pending keys, listed below)
Built:
- pnpm monorepo, TS 6.0.3 strict, Node 24 pinned (`.nvmrc`, `engines`), ESLint rules enforcing vendor-SDK and Claude-adapter boundaries, Vitest unit + DB projects, `pnpm verify` (root `package.json`, `eslint.config.mjs`, `vitest.config.ts`).
- CI: `.github/workflows/verify.yml` (Supabase local stack in Actions, verify, build).
- Env: `packages/core/src/env.ts` (zod, fail-fast for staging/production, `NeedsKeyError`).
- Database: `supabase/migrations/20261004000000_core_schema.sql` (25 tables per SPEC 7 v0.4, RLS forced on all, SELECT-only client grants, concierge hold via `released_to_user`, gate scope constraint), buckets in `supabase/config.toml`, `supabase/seed.sql`, types in `packages/schemas/src/db.generated.ts`.
- Auth: magic link (`apps/web/app/login`, `apps/web/app/auth/callback`, `apps/web/proxy.ts`, `apps/web/lib/auth.ts`).
- Adapters: base (`packages/integrations/src/base`), Claude (`.../claude`, models from live docs in `packages/core/src/models.ts`), Langfuse (`.../langfuse`), Stripe (`.../stripe`), Trigger.dev (`.../trigger`), DB + ledger (`.../db`), ops alerts (`.../ops`), redaction (`packages/core/src/redaction.ts`, ported from gods-i).
- Workflow: `trigger/trigger.config.ts`, limits (`trigger/src/limits.ts`), `gate()` (`trigger/src/gate.ts`), test task `gate-demo`, decision API `apps/web/app/api/gates/[gateId]/decision`.
- Billing: checkout, portal, webhook (`apps/web/app/api/billing/*`, `apps/web/app/api/webhooks/stripe`, `apps/web/lib/billing.ts`).
- Sentry web + workers with redaction; marketing/legal shell (DRAFT copy); `/admin` shell; `scripts/smoke-observability.ts`.
Exit checks:
- `pnpm verify` locally: unit `Test Files 8 passed (8) / Tests 44 passed (44)`; DB/integration `Test Files 4 passed (4) / Tests 80 passed (80)`; typecheck and lint clean. In CI: not verified (no GitHub remote yet; build/v1 is pushed once at the end, D32).
- RLS isolation: 65 tests in `supabase/tests/rls.test.ts` pass (user B sees zero of A's rows in 15 per-user tables; anon sees nothing; 10 global tables denied to clients; column-level profile writes; concierge hold).
- Sign up + Stripe checkout + webhook marks subscription active: `apps/web/test/billing.int.test.ts` 8/8 pass. Sign-up drives the real local GoTrue + Mailpit magic link (`supabase/tests/auth.test.ts`). Stripe API responses are hand-authored from the docs; signatures are generated and verified with stripe-node. Live test-mode run: NEEDS-KEY.
- Workflow pauses at gate, API completes it, workflow resumes: `trigger/test/gate-flow.int.test.ts` 6/6 pass against the real DB and decision service, with an in-memory stand-in for Trigger.dev waitpoints. Live run of `gate-demo` on Trigger.dev: NEEDS-KEY.
- Sentry test error and Langfuse test trace: not verified. `pnpm smoke:observability` printed `NEEDS-KEY: SENTRY_DSN, LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY. Nothing sent.`
- Extra: `next build` succeeds (14 routes + proxy). Smoke against local Supabase: public pages 200; `/app` and `/admin` 307 to `/login?next=...`; `/auth/callback` without code 307 to `/auth/error`; gate API unauthenticated 401; Stripe webhook unsigned 400.
Deviations from SPEC/PLAN: D40 to D55 (tooling versions, RLS access model, model IDs from live docs, Sentry privacy settings, Trigger.dev limit API, notFound for admin). Live-service checks deferred to keys per autopilot rules.
Open questions: Q15 (Haiku 4.5 retirement date).
Cost so far: $0 LLM, $0 vendor (no keys; fixtures and mocks only).
Needs from Manish (for the live checks of this phase): STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_ID_MONTHLY, NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY; TRIGGER_PROJECT_REF, TRIGGER_SECRET_KEY; SENTRY_DSN, NEXT_PUBLIC_SENTRY_DSN; LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY, LANGFUSE_BASE_URL; ANTHROPIC_API_KEY; Supabase staging keys; GitHub remote; Stripe CLI for local webhook forwarding.

## Phase 1 tasks
- [x] 1.1 Engine package format: zod schema, loader (weights sum to 1.0), version registry, campaign pinning
- [x] 1.2 engines/product (DRAFT, seeded from Gods-i learnings with source paths), INTERVIEW.md, CHANGELOG; engines/bd skeleton
- [x] 1.3 Agent framework: contract, budget enforcement, prompt versioning, structured outputs, critic hook
- [x] 1.4 Cost control: ledger on every call, campaign budget (pause 100%, stop 150%), DEV_MAX_LLM_USD guard
- [x] 1.5 CV ingest (PDF lib decision, DOCX) + A1 Profile Parser (canonical CV JSON, stable bullet ids, facts)
- [x] 1.6 A2 Preference Compiler
- [x] 1.7 A3 Company Scout, A4 Signal Analyst, A5 Fit Scorer; prefilter; scoring math; escalation; shortlist of 15
- [x] 1.8 A6 Research Analyst with citations; claims without source_url/observed_at dropped; 14-day brief cache
- [x] 1.9 A7 Problem Finder; A8 Assignment Writer; assignment PDF render
- [x] 1.10 ATS detection; Greenhouse, Lever, Ashby adapters; careers-page and Apify fallbacks; A9 Role Matcher; roles cache
- [x] 1.11 A10 CV Tailor + fact-lock validator + PDF/DOCX render; adversarial tests
- [x] 1.12 A11 Stakeholder Mapper with Apollo; collision control, next-title fallback, replacement offer
- [x] 1.13 A12 Outreach Writer (email + 2 follow-ups, opt-out line); A13 Critic
- [x] 1.14 Campaign workflow: stages, gates, company child runs, two-level state machine
- [x] 1.15 Admin console: start campaign, stage outputs with sources, decide gates, edit drafts, retry, cost
- [x] 1.16 Eval runner, 10 synthetic DRAFT profiles, automated checks, report, CSV, calibration mode
- [ ] 1.17 Record fixtures from one live run. BLOCKED (NEEDS-KEY: ANTHROPIC_API_KEY; APIFY_TOKEN and APOLLO_API_KEY for the full workflow run). Tooling done: `pnpm live-run`

## Phase 1 report: 2026-10-05
Status: passed on fixtures; live check pending (one live headless run and measured cost per user need ANTHROPIC_API_KEY, plus APIFY_TOKEN and APOLLO_API_KEY for the full workflow).
Built:
- Engine format and registry (`packages/schemas/src/engine.ts`, `packages/engines`), Product engine 0.1.0 DRAFT seeded from Gods-i with source notes (`engines/product/engine.yaml`, templates, INTERVIEW.md, CHANGELOG), BD skeleton (`engines/bd`).
- Agent framework with code checks, one retry, critic hook, input budgets, prompt versions (`packages/agents/src/framework.ts`); budget guards (`packages/core/src/caps.ts`, `packages/integrations/src/budget.ts`).
- Agents A1 to A13 (`packages/agents/src/a*.ts`); deterministic prefilter ported from Gods-i (`packages/core/src/prefilter.ts`); scoring math, escalation, calibration (`packages/core/src/scoring.ts`); fact-lock (`packages/core/src/factlock.ts`); collision control (`packages/core/src/collision.ts`).
- CV ingest (unpdf, mammoth) and rendering: assignment PDF, CV PDF + DOCX (`packages/docs`).
- Job sources: Greenhouse, Lever, Ashby feeds, careers page, Apify fallback without LinkedIn (`packages/integrations/src/jobs`); Apollo (`packages/integrations/src/apollo`).
- Workflow: `campaign` and `company-pipeline` Trigger.dev tasks over all five gates with payment wait, concierge hold, no-contact replacement (`trigger/src/workflow.ts`, `trigger/src/tasks/campaign.ts`); campaign start API (`apps/web/app/api/campaigns`).
- Admin console (`apps/web/app/admin`): start cycles, stage outputs with sources, decide gates on behalf, edit and release drafts, retry, cost per campaign.
- Evals (`evals/src`, `pnpm evals`), 10 synthetic DRAFT profiles; live-run tooling (`pnpm live-run`).
Exit checks:
- One live headless run on Manish's profile: NOT VERIFIED (NEEDS-KEY: ANTHROPIC_API_KEY; full workflow also APIFY_TOKEN, APOLLO_API_KEY). Substitute evidence: `trigger/test/workflow.int.test.ts` runs a full cycle on the real local DB with the offline demo model through Gates 1 to 5 (`Tests 3 passed (3)`): 15-company shortlist, 2 approved companies to `tracking`, cited briefs, 3 problems each, assignment PDFs, tailored CVs with fact maps, contacts, emails with follow-ups and opt-out line, agent_runs for A3 to A13.
- Every research claim has source_url and observed_at: demo eval `brief claims cited 20/20`, `signals all sourced 10/10`; code drops unsourced claims (`packages/agents/test/a6.test.ts`).
- Fact-lock adversarial tests: `packages/core/test/factlock.test.ts` `Tests 9 passed (9)` (invented metric, invented employer, changed dates, inflated title, merged/cross-role bullets, new achievements, invented skills all fail); the eval runner test shows an inflated metric stops the run for human review.
- Measured cost vs the $30 budget: NOT VERIFIED (no live calls; LLM spend $0). Estimate from SPEC 11.4 stands until the live run.
- Eval report generated: `pnpm evals --function product --mode demo` printed `eval product (demo): 190/190 checks passed, 70 items to rate, 0 pipeline errors`. Demo outputs are not rateable for quality.
- `pnpm verify`: unit `Tests 149 passed (149)`, DB/integration `Tests 91 passed (91)`.
Deviations from SPEC/PLAN: D56 to D67 (role rubric, release guard, unpdf, A1 source verification, job sources, Apify cost estimate, fact-lock rules, Apollo flow, workflow shape, demo model, eval runner, recordings git-ignored).
Open questions: Q15 (Haiku 4.5 retirement), Q16 (lane words), Q17 (pycache in reference clone).
Cost so far: $0 LLM, $0 vendor.
Needs from Manish before the live checks: ANTHROPIC_API_KEY with a spend limit and DEV_MAX_LLM_USD set; your CV file path and a preferences JSON for `pnpm live-run`; APIFY_TOKEN and APOLLO_API_KEY (and the Apollo terms check) for the full workflow; answers to engines/product/INTERVIEW.md; ratings of the eval CSV after the live run.

## Phase 2 tasks
- [x] 2.0 Local in-process runner (APP_ENV=local, no Trigger key) and demo A1 so the product runs end to end in a browser
- [x] 2.1 User-facing gate pages: onboarding (Gate 1), shortlist (Gate 2), company workspace (Gate 3), roles and CV (Gate 4), outreach queue (Gate 5)
- [x] 2.2 Concierge: admin QA queue; drafts hidden until admin release
- [ ] 2.3 Copy-to-send: copy subject and body, download assignment PDF, mark as sent (sent_at, contact_touches)
- [x] 2.4 Collision control and suppression enforced when drafting contacts
- [ ] 2.5 Reply capture and follow-up pre-confirmation; follow-up drafts for manual send
- [x] 2.6 Resend: gate-ready emails, daily digest, reminders and timeouts (SPEC 4.2), allowlist outside production
- [x] 2.7 Dashboard: cycle usage, pending gates, reply rate with completeness
- [x] 2.8 Billing live/test by env; cancel flow with reason captured to events
- [x] 2.9 Playwright e2e: sign up, pay (test), Gates 1 to 5, mark sent, mark reply
- [x] 2.10 Mini load test: 10 synthetic users, full cycle on fixtures, SLO results
- [x] 2.11 Google sign-in through Supabase Auth: built behind NEXT_PUBLIC_GOOGLE_SIGNIN; live sign-in NEEDS-KEY (Google OAuth client)

### Autopilot pause: 2026-10-05
Paused mid-Phase 2 because the machine is out of headroom: the data volume is 99% full (about 5 GB free of 460 GB) and RAM is 8 GB, so it swaps heavily (load average above 60). `next build` went from 24 s to 48 min; a single DB test file takes over 10 min. Risk of a full disk corrupting the local Supabase database.
Uncommitted work in the tree (written, typechecked, not yet verified or committed):
- 2.1 user pages: `apps/web/app/onboarding`, `apps/web/app/app/**`, `apps/web/components/{ui,client}.tsx`, `apps/web/lib/{data,outreach,api}.ts`, API routes under `apps/web/app/api/{cv,outreach,replies,followups,profile,dev}`; tests `apps/web/test/outreach.int.test.ts` (passed 5/5 before the slowdown).
- 2.0 follow-up (D70): local runner moved to a separate worker process (`scripts/local-worker.ts`, `pnpm dev:worker`); `apps/web/lib/runner.ts` calls it over localhost; the web app no longer imports workflow code.
- 2.2 admin QA queue: `apps/web/app/admin/qa/page.tsx`.
- 2.6 notifications: `packages/integrations/src/resend`, `trigger/src/notify.ts`, `trigger/src/tasks/notifications.ts`, test `trigger/test/notify.int.test.ts` (running when paused).
Resume: free disk space, then run `bash scripts/vcommit.sh "feat(web): user gate pages, QA queue, notifications (2.1, 2.2, 2.6)"` and continue from the first unticked Phase 2 task.
- 2026-10-05: resumed after disk cleanup (25 GB free, load average about 13).

### Mini load test (task 2.10): 2026-10-05
Command: `pnpm loadtest --users 10` (local stack, offline demo model, stubbed job boards and Apollo, gates decided automatically, 2 approved companies per user). `real 7.94` s.
Result: lostCampaigns 0, lostPipelines 0 (20 of 20 companies reached `tracking`), crossUserRowsVisible 0, duplicateSends 0, gate decisions 80, gate resume latency p50 72 ms / p95 217 ms / max 149 to 217 ms across two runs. All four SLO checks true.
Note: only 4 of 40 approved emails could be marked sent: every synthetic user targeted the same demo companies, so the 30-day collision rule (D72) correctly blocked the other users. Real users with different shortlists will not overlap this much. Live LLM latency is not represented (NEEDS-KEY); Phase 5 repeats this at 100 users with realistic latency.

## Phase 2 report: 2026-10-05
Status: complete locally; staging checks need keys and a staging deploy.
Built:
- User gate pages (`apps/web/app/onboarding`, `apps/web/app/app/**`): CV upload and parse status, preferences (Gate 1 inputs), payment step, Gate 1 confirm, shortlist with fit breakdown, sourced signals and reject reason chips (Gate 2), company workspace with cited brief and problem choice (Gate 3), roles and tailored CV downloads (Gate 4), outreach queue with email reveal only at Gate 5, copy-to-send and "I sent it" (Gate 5), pipeline with reply capture and follow-up confirmation, settings with cancel reason capture.
- Concierge: drafts held until admin release (DB-enforced), admin QA queue (`apps/web/app/admin/qa`).
- Send-time collision and suppression checks (D72); reply rate with completeness on the dashboard.
- Resend notifications with allowlist rail, gate-ready emails, 24 h / 72 h reminders, daily digest (`trigger/src/notify.ts`, scheduled tasks).
- Local worker (`pnpm dev:worker`) and demo sources so the product runs end to end on a laptop without vendor keys (D68, D70, D74).
- Google sign-in behind `NEXT_PUBLIC_GOOGLE_SIGNIN` (NEEDS-KEY).
Exit checks:
- e2e passes on staging: NOT VERIFIED (no staging deploy; needs Supabase staging, Trigger.dev, Stripe test keys). Locally: `pnpm e2e` printed `✓ 1 e2e/full-cycle.spec.ts:42:1 › full cycle in the browser (31.0s)`, `1 passed (42.1s)`.
- Concierge hold: `supabase/tests/rls.test.ts -t concierge` `Tests 3 passed`; `trigger/test/workflow.int.test.ts -t no_contact` `Tests 1 passed` (assignment held as admin_review, released_to_user false); admin release tested in `apps/web/test/admin.int.test.ts` `Tests 3 passed (3)`.
- Mini load test: `pnpm loadtest --users 10`: 0 lost runs, 0 cross-user rows, 0 duplicate sends, gate resume p95 217 ms (target under 10 minutes). Details above.
- `pnpm verify`: unit `Tests 149 passed (149)`, DB/integration `Tests 103 passed (103)`.
Deviations from SPEC/PLAN: D68 to D74. Shadcn/ui not yet used (plain Tailwind components); polish is Phase 3.
Open questions: Q15, Q16, Q17.
Cost so far: $0 LLM, $0 vendor.
Needs from Manish: Stripe test keys + Stripe CLI (real test checkout and webhooks), RESEND_API_KEY + verified sending domain + EMAIL_ALLOWLIST, Trigger.dev and Supabase staging keys for the staging e2e, Google OAuth client for Supabase Auth, D7 name and domain, final Terms and Privacy copy.

## Phase 3 tasks
- [x] 3.1 Onboarding polish: parsed profile editing, function picker (released engines only), preferences, progress saving
- [x] 3.2 Shortlist cards: fit breakdown, top 3 signals with source and date, one-line why you, batch approve
- [x] 3.3 Rich editors for assignments and emails (Tiptap); every edit saved as a diff for the feedback loop
- [x] 3.4 CV diff view with fact-lock markers
- [x] 3.5 Per-company stage tracker and live status (polling)
- [x] 3.6 "Defend it" checklist on each assignment
- [x] 3.7 Settings: data export, account deletion (completes within 7 days)
- [x] 3.8 Empty, loading, error and retrying states; mobile QA on gates
- [x] 3.9 Events instrumentation for every SPEC 18 metric
- [x] 3.10 Application status per role in /app/pipeline

## Phase 3 report: 2026-10-05
Status: complete
Built:
- Parsed CV corrections at onboarding (headline, bullet text, bullet removal; ids kept, facts recomputed with `withFacts` so the fact-lock uses the corrected text; refused once the cycle has started): `apps/web/lib/cv-edit.ts`, `apps/web/app/api/cv/edit/route.ts`, `CvEditor` in `apps/web/app/onboarding/onboarding-steps.tsx`
- Function picker: Product only (the released engine); a waitlist for the other functions records `waitlist.joined` events: `apps/web/app/api/waitlist/route.ts`. Progress saving: each onboarding step is stored as it is done (CV, preferences, payment), so a return visit resumes at the first missing step.
- Shortlist batch actions (Approve all, Skip all with a reason): `apps/web/app/app/gate-actions.tsx`
- Loading and error states for every /app page: `apps/web/app/app/loading.tsx`, `apps/web/app/app/error.tsx`; retrying and failed states are shown by StatusPill (Phase 2)
- Earlier in this phase: draft editing with diffs (3.3, D77), CV diff with fact-lock markers (3.4), stage tracker with polling (3.5), Defend it checklist (3.6), export and deletion (3.7, D75), SPEC 18 events and /admin/metrics (3.9), application status per role (3.10)
- Mobile check script: `scripts/lcp.ts` (`pnpm lcp`)
Exit checks:
- e2e, full self-serve cycle with concierge off: `pnpm e2e` -> "1 passed (47.5s)", run again -> "1 passed (52.3s)". One earlier run failed ("timed out waiting for Review an assignment on /app") because the helper checked visibility before the streamed page arrived; fixed in e2e/full-cycle.spec.ts (waits up to 5 s per load).
- Mobile LCP, target 2.5 s, production build (`next build` + `next start`, local stack):
  - Lighthouse 12 mobile (simulated slow 4G), median of 3: /login 1984 ms (runs: 1984, 2659, 1666), /auth/error 1665 ms (runs: 1665, 2361, 1660). Single runs go above 2.5 s; medians pass.
  - `pnpm lcp` (signed-in, Moto G4 viewport, 4x CPU, 150 ms RTT, 1.6 Mbps, cold cache, median of 3): /login 476, /app 760, /app/shortlist 440, /app/outreach 468, /app/pipeline 776, /app/settings 480, /app/company/[id] 472 ms. All pages 0 px horizontal overflow at phone width.
  - Lighthouse lists 157 KiB of unused JavaScript on /login; not acted on (target met).
- Export and deletion: `apps/web/test/account.int.test.ts` (export, deletion request, daily deletion job) passes inside `pnpm verify` (151 unit, 117 integration passing at commit 51a1a80).
- Mobile QA on gates: overflow measured, not verified by a person on a real phone. The e2e user had already passed Gate 2, so the shortlist page was measured without its decision controls.
Deviations from SPEC/PLAN: D77 (plain-text editors instead of Tiptap), D78 (how LCP is measured).
Open questions: Q15, Q16, Q17 (unchanged).
Cost so far: $0 LLM, $0 vendor.
Needs from Manish before next phase: nothing for Phase 4 build work (Gmail runs on fixtures until GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and Google OAuth verification exist). Rating a few Phase 3 screens on a real phone is welcome but does not block.

## Phase 4 tasks
- [x] 4.1 OAuth connect flow (gmail.send only, plus openid email), refresh token in Supabase Vault, mailbox status tracking. Google docs read first (D81)
- [x] 4.2 Send dispatcher: one email per mailbox per tick, daily cap 10 (rolling 24 h), spacing with jitter, recipient business hours (D79)
- [x] 4.3 Idempotent sends keyed send:{message_id} with a conditional claim; assignment PDF attached; opt-out line enforced (D80)
- [x] 4.4 Follow-ups in the same thread (threadId, In-Reply-To, References); only after "no reply yet"; cancelled on reply
- [x] 4.5 401 / invalid_grant: mailbox paused, one reconnect email, drafts kept
- [x] 4.6 Admin "pause all sends" switch (audited); bounce marking adds to suppression
- [x] 4.7 Copy-to-send stays available on every email, and is the fallback for send_unknown and non-allowlisted recipients
- [x] 4.8 EMAIL_ALLOWLIST enforced outside production in the Gmail adapter (test proves skip)

## Phase 4 report: 2026-10-05
Status: passed on fixtures; live check pending (20 real sends from Manish's mailbox need GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, GOOGLE_OAUTH_REDIRECT_URI, EMAIL_ALLOWLIST and a staging deploy).
Built:
- Gmail adapter (plain fetch): `packages/integrations/src/gmail/index.ts` (consent URL with PKCE, code exchange, refresh, revoke, send with no automatic retry, MailboxRevokedError and SendRejectedError), MIME builder `packages/integrations/src/gmail/mime.ts` (UTF-8 headers, PDF attachment, Message-ID, thread headers, header-injection safe)
- Migration `supabase/migrations/20261005000200_gmail_send.sql`: Vault-backed `mailbox_token_put` / `mailbox_token_get` (service_role only), secret deleted with the mailbox, send states `sending`, `send_unknown`, `bounced`, `profiles.timezone`
- Send rules `packages/core/src/send-schedule.ts`; shared send-time checks `packages/integrations/src/db/outreach-checks.ts` (copy-to-send and Gmail use the same suppression and collision rules)
- Dispatcher `trigger/src/send.ts`, scheduled task `trigger/src/tasks/send.ts` (every 5 min, concurrency 1), local worker runs it every 5 min and on POST /send-dispatch
- Web: `/api/gmail/connect`, `/api/gmail/callback` (state cookie + PKCE, user check), `/api/gmail/disconnect` (revokes at Google), settings "Sending email" section, timezone capture, `/api/outreach/[id]/bounce`, admin pause switch on /admin, send states on the outreach and pipeline pages
Exit checks:
- 20 real sends from Manish's mailbox to allowlisted addresses on staging: not run, blocked on GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET and a staging deploy. Simulated instead: `pnpm exec vitest run --project rls trigger/test/send-rehearsal.int.test.ts` -> "Tests 1 passed (1)": the real adapter against a fake Google endpoint sent all 20 exactly once, at most 10 per 24 h, at least 20 min apart, all inside New York business hours.
- Forced-retry test, zero duplicate sends: `trigger/test/send.int.test.ts` "forced retry" -> passes: a timeout parks the email in send_unknown and 3 later ticks make no second call; two dispatchers racing on one email send it once.
- Revoked-token test: same file, "revoked token" -> passes: mailbox status revoked, email kept as approved, one reconnect email, later ticks send nothing and email no one.
- Full suite at commit 3d0b0e4: `pnpm verify` -> 169 unit, 137 integration passed. `pnpm e2e` -> "1 passed (55.6s)" (copy-to-send path unchanged).
Deviations from SPEC/PLAN: D79, D80, D81. One addition: consent also asks for `openid email` (gmail.send cannot read the address).
Open questions: Q18 (Google OAuth app, 7-day tokens in Testing), Q19 (follow-up subject prefix vs threading, not verified).
Cost so far: $0 LLM, $0 vendor.
Needs from Manish before the live check: Google Cloud OAuth client (web), consent screen with the gmail.send scope, your mailbox and the allowlisted test addresses added as test users, the three GOOGLE_OAUTH_* values, EMAIL_ALLOWLIST, and a staging deploy.
