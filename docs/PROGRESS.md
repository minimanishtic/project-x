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

## Phase 5 tasks
- [x] 5.1 Load test, 100 synthetic users on fixtures (demo model with 1.5 s jittered latency, production pools emulated, Gmail into a sink). The "10 users with live Claude calls" part is blocked on ANTHROPIC_API_KEY
- [x] 5.2 Tune queue limits one variable at a time; runs recorded below
- [x] 5.3 SPEC 17 alerts wired through the ops alerter (n8n webhook); each fired once in test. Live Slack delivery needs N8N_ALERT_WEBHOOK_URL
- [x] 5.4 Runbooks in docs/runbooks/ (SPEC 17 list plus general alerts)
- [ ] 5.5 Reconcile usage_ledger against vendor dashboards: blocked, no live vendor spend yet (needs ANTHROPIC_API_KEY, APIFY_TOKEN, APOLLO_API_KEY)
- [x] 5.6 Security pass: RLS review, secret scan of history, dependency audit, admin route checks
- [x] 5.7 Backup and restore drill, local stack. The staging drill is blocked on a staging Supabase project
- [x] 5.8 BD engine: business_development CV category, 10 synthetic DRAFT eval profiles, demo evals pass. Not released: stays draft and hidden from the function picker until engines/bd/INTERVIEW.md is filled (Q20, D85)

### Load test runs (5.1, 5.2)
All runs: `pnpm loadtest --users 100 --llm-latency-ms 1500 --per-user-pipelines 3 --gmail-share 0.5 --distinct-contacts`, local stack, demo model, fixtures. One variable changed per run.

| Run | claude-limit | Wall clock | Model calls | Pool wait p95 | Gate resume p50 / p95 / max | Lost runs | Duplicate sends | Cross-user rows | Result |
|---|---|---|---|---|---|---|---|---|---|
| A | 20 | 593 s | 7,300 | 36.7 s | 73 ms / 29.3 s / 37.8 s | 0 | 0 (200 copy-to-send, 200 Gmail) | 0 | pass |
| B | 40 | crashed at 324 s | | | | | | | fail: `save problem: Timed out acquiring connection from connection pool` (PostgREST PGRST003); the load test also died on the unhandled rejection |
| C | 40, after fix D87 | 451 s | 7,300 | 19.7 s | 155 ms / 5.3 s / 8.6 s | 0 | 0 (200 copy-to-send, 200 Gmail) | 0 | pass |

Fix between B and C: the service Supabase client retries PGRST000 to PGRST003, which never reach the database (D87, `packages/integrations/src/db/retry-fetch.ts`); the load test counts a rejected pipeline as lost instead of crashing. Recommendation: keep `claudeRealtime.total` at 20 until live Claude rate limits are known (the real limit is Anthropic's tier, not ours); 40 halves gate wait on fixtures. Earlier 10-user run without `--distinct-contacts`: 20 of 20 copy-to-send attempts and 15 of 20 Gmail sends correctly blocked by collision control, because all users shared the same demo contacts.

## Phase 5 report: 2026-10-05
Status: passed on fixtures; live checks pending (10 live-Claude users and cost per user need ANTHROPIC_API_KEY; ledger reconciliation needs live vendor keys; alert delivery to Slack needs N8N_ALERT_WEBHOOK_URL; staging backup drill needs a staging Supabase project).
Built:
- Load test with production pools, Gmail sink and monitor pass: `scripts/loadtest.ts`
- PostgREST no-connection retry in the service client: `packages/integrations/src/db/retry-fetch.ts`
- SPEC 17 monitor and `ops-monitor` task (15 min): `trigger/src/monitor.ts`, `trigger/src/tasks/notifications.ts`; run failures recorded by `onFailure` (`recordRunFailure` in `trigger/src/workflow.ts`); migrations `20261005000300_ops_monitor.sql` (gates.resumed_at, agent_runs.critic_passed_first), `20261005000400_ops_spend_fn.sql`
- Runbooks: `docs/runbooks/` (Gmail token revoked incl. Testing-mode 7-day expiry, Google verification, Apollo, Claude overload, Apify output changed, engine rollback, export and deletion, wrong send, other alerts)
- Security: page-level admin guards (D83), pnpm overrides for ws and tar (D84)
- Backup drill: `scripts/backup-drill.sh` (local only, refuses other containers)
- BD: `business_development` category (D85), `engines/bd/evals/v1` (10 DRAFT profiles), generator `scripts/gen-bd-evals.ts`
- `pnpm env:check`: names only, SET / MISSING / INVALID, never values (`scripts/env-check.ts`, `envStatus` in `packages/core/src/env.ts`)
Exit checks:
- Load test meets every SLO in SPEC 2, on fixtures: run C above, `"slo": {"zeroLostRuns": true, "noCrossUserData": true, "gateResumeUnder10Min": true, "zeroDuplicateSends": true}`. Cost per live user within budget: not verified, blocked on ANTHROPIC_API_KEY (fixture spend $0).
- Every alert fired once in test: `trigger/test/monitor.int.test.ts` -> "Tests 9 passed (9)": failed_step_rate, cost_over_budget, queue_depth (only after 15 min over 500), gate_resume_latency, critic_fail_rate, gmail_revoked_daily, run_failed, plus quiet and 6-hour de-dup cases. Delivery uses the real alerter against a fake n8n webhook. Apollo credits under 20%: not implemented, needs APOLLO_API_KEY and a documented credits endpoint (not verified).
- Security pass: `git log --all -p` scanned for 15 key patterns across 58 commits: only the fake test string `sk-ant-test-1234567890`; `.env.example` is the only tracked env file. RLS: 26 of 26 public tables have RLS enabled and forced; global tables have no client policies; token and spend functions are service_role only. `pnpm audit --prod` -> "No known vulnerabilities found"; 3 dev-only advisories left inside the trigger.dev CLI (D84). Admin: layout, 6 pages and 6 server actions check the admin role; the dev route is refused outside local.
- Backup drill: `bash scripts/backup-drill.sh` -> "dump_bytes=1957790 seconds=2 restore_errors=0", "row counts match for every public table (26 tables)", auth.users 2 = 2.
- Evals after the agent and schema changes: `pnpm evals --function product` -> "190/190 checks passed, 70 items to rate, 0 pipeline errors"; `pnpm evals --function bd` -> same.
- Full suite at commit 0330b76: `pnpm verify` -> 173 unit, 146 integration passed.
Deviations from SPEC/PLAN: D82 to D88.
Open questions: Q15, Q16, Q17 (see the final report for recommended answers).
Cost so far: $0 LLM, $0 vendor.
Needs from Manish: see the final report.

## Final autopilot report: 2026-10-05
Phases A, 0, 1, 2, 3, 4 and 5 are built. Tags: phase-A-done to phase-4-done, phase-5-done. LLM and vendor spend for the whole build: $0 (offline demo model and recorded fixtures). Honest status per phase:

| Phase | Status |
|---|---|
| A audit | complete |
| 0 foundations | complete; live-service checks (Langfuse trace, Sentry event, staging) pending keys |
| 1 engine and agents | passed on fixtures; live check pending: one live headless run on your CV and measured cost per user (ANTHROPIC_API_KEY; full workflow also APIFY_TOKEN, APOLLO_API_KEY) |
| 2 web app and billing | complete locally; staging checks need keys (Stripe test keys, Resend) and a staging deploy |
| 3 UX | complete |
| 4 Gmail sending | passed on fixtures; live check pending: 20 real sends from your mailbox (GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, GOOGLE_OAUTH_REDIRECT_URI, EMAIL_ALLOWLIST, staging deploy), plus the "Re:" threading test (D86) |
| 5 hardening | passed on fixtures; live checks pending: 10 live-Claude users and cost per user (ANTHROPIC_API_KEY), ledger reconciliation (live vendor keys), Slack delivery (N8N_ALERT_WEBHOOK_URL), staging backup drill (staging Supabase project) |

### (a) What works end to end, with commands (local stack, no keys)
1. `pnpm install`, `pnpm exec supabase start`, then `pnpm env:check` to see which variables are SET or MISSING (names only).
2. Env files: see "Environment files" below. For the local stack, `pnpm env:local` prints the local Supabase values.
3. `APP_ENV=local LLM_MODE=demo pnpm dev:worker` and `pnpm dev`: sign up by magic link (Mailpit at http://127.0.0.1:54324), upload a CV, correct it, set preferences, local test payment, Gates 1 to 5, copy-to-send or Gmail states, mark sent, mark reply, follow-ups, pipeline, settings, export, deletion, /admin console (concierge release, gate decisions, retry, pause all sending, metrics).
4. `pnpm verify`: typecheck, lint, 173 unit tests, 146 integration and RLS tests.
5. `pnpm e2e`: the full cycle in a real browser (last run "1 passed (55.6s)").
6. `pnpm evals --function product` and `--function bd`: 190/190 automated checks each, reports in `evals/reports/`.
7. `pnpm loadtest --users 100 --llm-latency-ms 1500 --claude-limit 40 --per-user-pipelines 3 --gmail-share 0.5 --distinct-contacts`: every SPEC 2 SLO on fixtures (run C in Phase 5).
8. `pnpm lcp` (after `next build` and `next start`): mobile LCP per page. `bash scripts/backup-drill.sh`: local dump, restore and row-count check.

### Environment files (what reads what)
- Web app: `next dev` / `next start` run in `apps/web` and Next.js loads `.env`, `.env.local`, `.env.development(.local)` from `apps/web/` only, not the repo root (https://nextjs.org/docs/app/guides/environment-variables).
- Trigger.dev: `trigger dev` loads `.env`, `.env.development`, `.env.local`, `.env.development.local`, `dev.vars` (https://trigger.dev/docs/deploy-environment-variables); run it from `trigger/`. Which folder it resolves them from: not verified, assume its working directory. Deployed tasks read only the variables set in the Trigger.dev dashboard.
- Scripts (`pnpm dev:worker`, `live-run`, `loadtest`, `evals`, `smoke:observability`) and Vitest load no env file at all; they see only the shell environment. The local worker runs the workflow, so it needs the same values as the web app.
- So one root `.env.local` is not enough on its own. Recommended: keep one root `.env.local`, symlink it (`ln -s ../../.env.local apps/web/.env.local`, `ln -s ../.env.local trigger/.env.local`), and run scripts with Node's loader: `pnpm exec tsx --env-file-if-exists=.env.local scripts/<name>.ts` (checked: tsx passes `--env-file` and `--env-file-if-exists` through to Node 24). The package.json tsx scripts now pass `--env-file-if-exists=.env.local` (shell variables still win), except `env:check`, which loads its own `--file`. `pnpm env:check` shows whether both symlinks exist and point at the checked file.
- `.gitignore` ignores `.env*` and re-includes only `.env.example`, so `.env.local` and the symlinks are never committed.

### (b) Stubbed, and what unlocks it
| Stub (code marked NEEDS-KEY) | Unlocks with |
|---|---|
| Claude calls (demo model and fixtures today), live evals, cost per user, 10 live users in the load test | ANTHROPIC_API_KEY with a spend limit; DEV_MAX_LLM_USD |
| Job listings beyond ATS feeds (Indeed, Google Jobs, Naukri actors) | APIFY_TOKEN |
| Contacts and verified emails | APOLLO_API_KEY (and the Apollo terms check) |
| Gmail connect and sending | GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET, GOOGLE_OAUTH_REDIRECT_URI; GOOGLE_OAUTH_APP_TESTING stays true until verification |
| Checkout, portal, webhooks | STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_ID_MONTHLY, NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY (test mode) |
| Product notifications (gate ready, reminders, digest, reconnect) | RESEND_API_KEY, NOTIFY_FROM_EMAIL, EMAIL_ALLOWLIST |
| Durable runs and schedules (local worker today) | TRIGGER_SECRET_KEY, TRIGGER_PROJECT_REF |
| Traces and errors | LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY, LANGFUSE_BASE_URL; SENTRY_DSN |
| Alerts to Slack | N8N_ALERT_WEBHOOK_URL |
| Apollo credits alert | APOLLO_API_KEY plus a documented credits endpoint (not verified) |
| BD engine release | your answers in engines/bd/INTERVIEW.md |

### (c) Decisions made on autopilot ("auto" in DECISIONS.md)
- D34: Q-A3: LinkedIn backup actor company data is moot; no LinkedIn actors at all (D15)
- D35: Q-A4: follow-up 1 becomes eligible 3 business days after the initial email, follow-up 2 at 7 business days; each still needs the user's "no reply yet" confirmation
- D36: Q-A5: Product engine penalises CXO/SVP targets by default; a user's own seniority preference (Gate 1) can include C-level and overrides the engine default
- D37: Q-A6: Apollo verified emails only; no second verifier (NeverBounce) in V1
- D38: Q-A7: no Gods-i database data used in V1; calibration starts from synthetic eval profiles and live usage
- D39: Q-A8: all engine-level (E) rows in audit section 7 become DRAFT engine content; personal (P) rows only appear as example preferences in eval fixtures
- D40: TypeScript pinned to 6.0.3, not 7.0.2
- D41: Supabase CLI as a dev dependency (`supabase` 2.119.0 via pnpm), not the global brew install
- D42: JSON Schema for structured outputs via zod 4 built-in `z.toJSONSchema`, no zod-to-json-schema dependency
- D43: Workspace packages export TypeScript source (no build step); Next.js `transpilePackages`; Trigger.dev and Vitest compile TS directly
- D44: Architecture invariants enforced by ESLint `no-restricted-imports`: vendor SDKs only in packages/integrations (and the Trigger.dev SDK in trigger/); the Claude ...
- D45: CI runs RLS tests against the Supabase local stack inside GitHub Actions (Docker on ubuntu runners), not a staging branch DB
- D46: RLS access model: clients get SELECT on their own rows only (plus column-limited UPDATE on profiles); every write goes through server code with the secret key; ...
- D47: Model tiers from live docs on 2026-10-04: Small `claude-haiku-4-5` ($1/$5), Mid `claude-sonnet-5-5` ($2/$10; Sonnet 5.5 exists), Top `claude-opus-5-5` ($4/$20, cache ...
- D48: Claude adapter uses `messages.parse` with `zodOutputFormat` (SDK 0.131.0), SDK retries off (our retry layer owns backoff), automatic prompt caching, adaptive thinking ...
- D49: Langfuse via `@langfuse/tracing` + `@langfuse/otel` 5.11.1 on OpenTelemetry NodeSDK; env var `LANGFUSE_BASE_URL` (was LANGFUSE_HOST in the kit); no-op tracer when ...
- D50: SPEC 12.4 queues map to Trigger.dev 4.7 `concurrencyLimit()` named limits (claude-realtime 20, apify 5, apollo 2, ats-feeds 10, doc-render 4) and inline `perKey` ...
- D51: Gate decisions are claimed in the DB (`status waiting -> decided`, conditional update) before the Trigger.dev token is completed; on a resume failure the claim is ...
- D52: Stripe: stripe-node 23.0.0 (API 2026-09-30.endive); `current_period_end` read from the subscription item; webhooks re-fetch the subscription (source of truth) instead ...
- D53: Code rail: the Stripe adapter refuses any non-test key outside APP_ENV=production
- D54: Sentry 11 (`@sentry/nextjs`, `@sentry/node` 11.4.0) with `sendDefaultPii: false` and `dataCollection` turned off for bodies, headers, cookies, query params, user ...
- D55: Non-admins requesting /admin get a 404 (`notFound()`), not 403
- D56: Engine schema adds `role_rubric` (A9 role scoring) beside the SPEC company `selection_rubric`; role rubric seeded from the Gods-i job rubric (5 criteria, weights ...
- D57: Engine loader refuses `status: released` while any rubric, signal, stakeholder, angle or critic item is still DRAFT
- D58: D21b resolved: PDF text extraction with `unpdf` 1.8.1 (MIT, pdf.js serverless build, updated 2026-08); DOCX with `mammoth` 1.13.0; scanned PDFs rejected when average ...
- D59: A1 output is verified in code against the CV text (employer/title/bullet token coverage, no numbers absent from the CV) and ids, metrics and facts are assigned by code
- D60: Job sources (D14 implemented): Greenhouse, Lever (global + EU host), Ashby keyless feeds via `fetch` (no SDKs); ATS detected from careers URL/HTML; careers-page ...
- D61: Apify cost logged as an estimate ($0.005 per item) until a live run measures real actor pricing
- D62: Fact-lock rules in code: employer/title/dates copied exactly; exactly one source bullet per tailored bullet, same role, used once; numeric tokens identical; at most 3 ...
- D63: Apollo: free People API Search, then Bulk Enrichment only for ranked people who pass collision control, in batches of up to 3; `reveal_personal_emails` and phones ...
- D64: Workflow: `campaign` task (Gate 1, payment wait, shortlist, Gate 2, start pipelines) and `company-pipeline` task per approved company (concurrencyKey user_id, 3 per ...
- D65: Offline demo model (`LLM_MODE=demo`, APP_ENV=local only, outputs marked [DEMO]) so the pipeline, admin console and load tests run without an Anthropic key; it is not ...
- D66: Eval runner: 10 synthetic DRAFT profiles (fictional; engines/product/evals/v1), headless pipeline per profile (shortlist, 2 companies: brief, problems, assignment ...
- D67: Task 1.17 tooling: `pnpm live-run --cv <file> --prefs <json>` parses a real CV with A1 and runs the headless pipeline against Claude in FIXTURE_MODE=record.
- D68: Local in-process runner: when APP_ENV=local and TRIGGER_SECRET_KEY is unset, the web server runs the same workflow code in-process (tokens held in memory, not ...
- D69: Demo model gains an A1 responder that structures "Employer, Title, YYYY-MM to YYYY-MM" CV lines (local demo and e2e only)
- D70: Local runner moved out of the Next.js process into `scripts/local-worker.ts` (`pnpm dev:worker`, localhost only); `apps/web/lib/runner.ts` calls it over HTTP.
- D71: Notifications via Resend REST with Idempotency-Key; outside production only EMAIL_ALLOWLIST recipients (others logged and skipped, enforced in the adapter); ...
- D72: Collision control and suppression are re-checked at "mark as sent" (another user's touch in 30 days blocks; a suppressed address skips the email) in addition to ...
- D73: Cancel flow captures a reason to `events` (`billing.cancel_reason`), then hands off to the Stripe Customer Portal for the actual cancellation; live vs test billing ...
- D74: Browser e2e runs on the local stack with `next dev`, the local worker and the offline demo model (demo stand-ins for job boards and Apollo when LLM_MODE=demo); the ...
- D75: Export and deletion need a sign-in within 15 minutes (session `iat`); deletion request stops work immediately (cycle closed, unsent emails cancelled), a daily job ...
- D76: Edits to generated drafts are stored in `draft_edits` (before, after, diff) for the SPEC 18 feedback loop
- D77: Draft editing uses plain-text fields (assignment sections, email subject and body) instead of Tiptap; every edit stored as a word diff in draft_edits; edited ...
- D78: Mobile LCP is measured two ways: Lighthouse 12 (simulated slow 4G, mobile) on public pages, median of 3; and a Playwright + DevTools Protocol script (`pnpm lcp`) on ...
- D79: Send window uses the company HQ timezone (US: America/New_York, IN: Asia/Kolkata), then the user's browser timezone (stored on profiles), then UTC; weekdays 09:00 to ...
- D80: Gmail sends are at most once: a conditional claim (approved -> sending) shared with copy-to-send, one Gmail call with no automatic retry, and an unknown outcome ...
- D81: Gmail consent requests `openid email gmail.send` with offline access, prompt=consent and PKCE (S256); the address comes from the id_token; mailboxes are keyed on ...
- D82: SPEC 17 monitor runs every 15 min (`ops-monitor`, concurrency 1) and reads the database: failed steps = `stage.failed` + `stage.needs_human` audit rows vs agent_runs ...
- D83: Admin pages check the admin role in each page as well as the layout
- D84: pnpm overrides pin ws ^8.21.0 (high, via @trigger.dev/sdk) and tar ^7.5.21 (critical/high, via the trigger.dev CLI).
- D87: The service Supabase client retries PostgREST PGRST000 to PGRST003 (no database connection or pool acquisition timeout) up to 5 attempts with backoff; other errors ...

Decisions you made are logged with status "Manish" (D1 to D33 range, D85, D86, D88).

### (d) Eval results and samples to rate
- Product: `evals/reports/2026-10-05-05-26-product-demo.md`: 190/190 checks (shortlist size, hard filters, sourced signals, cited claims, one-page assignments, fact-locked CVs, stakeholder mapping, email limits, opt-out line), calibration suggests approve 58 / review 48, 70 items listed for blind rating.
- BD: `evals/reports/2026-10-05-05-26-bd-demo.md`: same 190/190 on the 10 synthetic BD profiles.
- These are demo-model outputs (marked [DEMO]): they prove the pipeline and guardrails, not writing quality. Rate the 70 items after the first live run: `pnpm evals --function product --mode live` (needs ANTHROPIC_API_KEY, about 10 profiles).

### (e) Manual steps left (yours)
1. Google: create the OAuth client and consent screen (Testing mode, gmail.send only, yourself as test user; Q18), then submit verification once the domain and legal pages exist. Until then test mailboxes reconnect weekly.
2. Legal copy: privacy policy and terms (needed for Google verification and Stripe).
3. Apollo: confirm the terms allow this use before turning on APOLLO_API_KEY.
4. Stripe: live mode, live price and live keys are your action; the build only runs test mode (code refuses non-test keys outside production).
5. Domain and product name (D7), Resend DNS.
6. Staging: Supabase staging project, Trigger.dev project, Vercel project; then staging migrations and deploy are yours.
7. BD engine content: engines/bd/INTERVIEW.md.
8. Live checks after keys: Phase 1 live run, Phase 4 20 sends plus the "Re:" test (D86), Phase 5 live load test and ledger reconciliation, staging backup drill.

### Open questions restated, with recommended answers
- Q15, Small tier after Haiku 4.5: Haiku 4.5 is still the current small model. Recommendation: keep it, check the Anthropic deprecations page before launch, and if a retirement date is announced, move the Small tier to the Mid model in `packages/core/src/models.ts` (one line, higher cost on A1, A3, A5) until a successor is listed.
- Q16, lane words vs title words: fine for Product. Recommendation: when you fill BD (or any next engine), add a `lane_title_words` map to engine.yaml so lane ids like `program_mgmt` match "Program Manager"; I add the schema field in the same change.
- Q17, `__pycache__` in the Gods-i reference clone: harmless and git-ignored. Recommendation: delete it yourself with `rm -rf ~/Projects/_reference/gods-i/tasks/__pycache__` (deleting outside this repo is a hard stop for me).

### Push
Branch `build/v1` and tags are local. Pushing needs your confirmation (see chat).

## TEST PLAN: live runs on Manish's CV (agreed 2026-10-05)
Same CV (`~/Downloads/Product Manager.pdf`) and preferences (`./my-preferences.json`, git-ignored) in every run, so only one thing changes per test. Contacts are fixtures in all three (Apollo Free plan). Live evals are skipped. Manish rates the outputs before Tests 2 and 3 are decided.

| Test | When | signals_top_n | max_searches_per_company | Search provider | search_cache | Replay of earlier recordings |
|---|---|---|---|---|---|---|
| 1 Baseline | now | 40 (about all scout candidates) | 8 | Claude web search | off | none (FIXTURE_MODE=record) |
| 2 Lean | on Manish's go | 20 (by free-data rank) | 3 | Claude web search | off | none, so its cost is real |
| 3 Tavily | on Manish's go | 40 | 8 | Tavily instead of Claude web search | off | none |

- Settings are config values: `pnpm live-run ... --signals-top-n N --max-searches N --search-cache on|off` (defaults in `evals/src/live.ts` LIVE_DEFAULTS) and are written to `00-settings.json` in each run folder.
- Logged per candidate (`03-candidates.md` / `.csv`): prefilter result, rank from free data only (domain overlap, then scout order), signals kept and dropped with the search that found each, rank after signals, picked or not. Searches, tokens and cost per step and per phase (`90-cost-per-step.csv`, `90-cost-per-phase.csv`).
- Test 1 command: `DEV_MAX_LLM_USD=15 FIXTURE_MODE=record pnpm live-run --cv ~/Downloads/"Product Manager.pdf" --prefs ./my-preferences.json`
- Test 2 command: same plus `--signals-top-n 20 --max-searches 3 --search-cache off`.
- Test 3: the Tavily adapter is built only after Manish approves Test 3, after reading Tavily's current docs and pricing (CLAUDE.md zero-assumption rule).
- Results of each test are appended below this section.

### Test 1 results (2026-10-05, run folder `evals/reports/live-2026-10-05-10-54`, git-ignored)
Settings: signals_top_n 40, max_searches_per_company 8, Claude web search, search_cache on (empty before the run; 40 entries after), FIXTURE_MODE=record. Wall clock 834 s.
- Cost: Claude $5.1945 total, 223 web searches; Apify $0 (no deep dive reached the roles step). By agent: A4 signals $3.91 (40 calls, 201 searches, about $0.10 per company), A5 fit $0.35 (68 calls), A6 research $0.50 (3 calls, 22 searches), A8 assignment $0.21, A3 discovery $0.12, A7 $0.07, A13 $0.03, A1 $0.007.
- Shortlist: 46 candidates, 0 rejected by hard filters, 40 signal-checked, 53 signals kept, 76 dropped (no source, unknown type or stale), 15 picked. Checks passed: hard filters respected, every kept signal sourced and dated, every brief claim cited.
- Deep dives: 0 of 3 completed. CleverTap: A7 returned 0 problems twice (A6 hit its search limit, 8 mostly company-fact claims). Darwinbox, Chargebee: the A8 critic failed twice.
- Findings (not fixed yet, waiting for Manish):
  1. Product bug: the A13 critic prompt and the engine critic_rules are email-only, so assignments are judged as emails (opt-out line, 30-second read, greeting). Affects the production workflow too; demo mode hid it.
  2. Live-run bug: the critic received only the company domain as context (copied from the eval runner, which passes "eval"); the workflow passes problem and claims.
  3. A7 requires exactly 3 problems; with thin evidence it correctly refuses to invent but then fails the company instead of returning fewer.
  4. A3 discovery ran 0 web searches (1 call, budget 10): companies came from model knowledge, not live sources. Needs a prompt or setting change so discovery searches.
  5. The CV used (`~/Downloads/Product Manager.pdf`) parses as a template resume ("FIRST LAST", "Product Manager, Resume Worded"), not Manish's CV.
- Rating sheet: 20 items (CV parse 1, shortlist companies 15, briefs 2, problem statements 2); no assignments, roles or emails.

## LinkedIn contacts without Apollo (L1 to L9) report: 2026-11-20
Status: blocked at L9 (the Apify token on the staging worker is rejected, Q61). L1 to L8 complete.
Built:
- L1 `supabase/migrations/20261120000000_linkedin_contacts.sql`: `contacts.linkedin_url`, `outreach_messages.channel`, do-not-contact by profile.
- L2 `packages/core/src/collision.ts`: contact picking by channel.
- L3 `packages/core/src/linkedin.ts`, `trigger/src/persist.ts`, `trigger/src/research/collectors.ts`: people saved as contacts, people-only lookup.
- L4 `packages/agents/src/a18-linkedin-writer.ts`, A13 `linkedin` rubric, `engines/pmm` 0.5.12 (`linkedin_outreach`, template; every new item DRAFT).
- L5 `trigger/src/stages/linkedin-contacts.ts`: one lead and one recruiter, the others listed.
- L6, L7 `trigger/src/workflow.ts`, `trigger/src/send.ts`, `packages/integrations/src/db`: LinkedIn path, `CONTACTS_SOURCE`, Gmail sender ignores LinkedIn rows, restart at the contacts step.
- L8 `apps/web`: Gate 5 and pipeline screens, edits, do-not-contact by profile, shared labels.
Exit checks:
- `pnpm verify` (after L8): exit 0; 407 unit tests, 204 integration and RLS tests passed.
- `pnpm evals` (after L4): product 290/290; `pnpm evals --function pmm`: 330/330.
- `pnpm --filter @app/web build`: compiled successfully.
- Staging migration: applied through the Supabase MCP; 3 new columns, 2 constraints, 1 index found; version 20261120000000 recorded.
- Deploys: Trigger.dev worker 20261119.1 "Deployment completed successfully"; Vercel production URL https://project-x-staging-rose.vercel.app ready, terms page shows the new sentence.
- `research-diagnostic` (run_06gvbjc8il0e88itvc7jmanka2): 7 passed, 4 failed. Apify token HTTP 401.
- Rerun of Rillet and Mixpanel: not started. The Gate 5 and pipeline screens for LinkedIn are not verified on staging.
Deviations from SPEC/PLAN: SPEC still describes Apollo contacts and email outreach; D208, D211 and D212 record the change. SPEC not rewritten.
Open questions: Q61 (Apify token), Q62 (300-character edits), Q57 (pricing), Q59 (India database), Q42 (renewal; access during retries).
Cost so far: none this session.
Needs from Manish before next phase: a valid APIFY_TOKEN on the staging worker (Trigger.dev, Project X, Production, Environment variables); then the diagnostic and the two reruns; sign in as the V8 test user to review Gate 5.

### L9 outcome (2026-11-20, later the same day)
Status: L9 complete; V8 waits for Manish's review at Gate 5 (V9).
- Keys: Manish replaced the Apify token and the Claude key on the staging worker (Q61). `research-diagnostic` run_06gvhd3kkmeketdmnev9gng0a2: 13 passed, 0 failed (two new checks: key shape, and a free models list).
- Rillet (user_company 25932026): four reruns. 1: Claude key rejected (HTTP 401). 2 and 3: drafts written, reviewer failed them twice, nothing saved. 4 (worker 20261120.3, graded review, D213): status `await_g5`, 3 LinkedIn drafts for 1 recruiter (note 170 characters, message 398 with the brief link, follow-up 215), 4 reviewer notes in the audit trail.
- Mixpanel (user_company eb884ddd): one run: people lookup found 8 people and 3 recruiters (Apify $0.10); status `await_g5`, 6 LinkedIn drafts for 1 lead (Director, NA Marketing) and 1 recruiter (Head of Global Talent Acquisition, GTM & GA); notes saved for both.
- Restart at the contacts step: confirmed on staging; no research, brief or role calls in any rerun.
- Exit checks: `pnpm verify` exit 0 (419 unit, 206 integration); evals PMM 330/330, product 290/290; worker 20261120.3 "Deployment completed successfully".
- Cost: $0.48 on staging from the usage ledger (Claude $0.2624 in 23 calls, Apify $0.2218 in 16 calls).
- Not verified: the Gate 5 and pipeline screens on staging; whether the drafts read well to Manish; the messages have not been sent to anyone.
- Open: Q62, Q63, Q64, Q57.

## H1 truth guardrails (audit fixes): 2026-11-21
Status: complete in code; not yet run live
Built:
- O1: `packages/integrations/src/research/layers.ts` (`isAbsence`, `unchecked`), `trigger/src/research/collectors.ts`.
- A3: `packages/agents/src/framework.ts` (`rejectedBy`, `releasableDraft`), `trigger/src/workflow.ts`.
- A2: `packages/agents/src/research-agents.ts` (`unsupportedByItem`), `packages/agents/src/quotes.ts`, `packages/agents/src/a8-assignment-writer.ts` (`checkQuotes`, `unquoteResearcherWording`); research cache `tools-v2`; prompts a14-v2, a8-brief-v8.
- A1: `packages/core/src/facts.ts` (number reader), `packages/core/src/factlock.ts` (`factLock`, `revertToSource`); prompt a10-v2.
- A7: `checkLinks`, `stripLinks` in the brief writer; `apps/web/lib/brief-links.ts` for the public brief page; data fence escaped in any letter case.
- Code repair as a last resort: `AgentDef.repair` in the framework; audit rows `cv.reverted_to_source`, `assignment.repaired_by_code`, `research.claims_unsupported`.
Exit checks: `pnpm verify` exit 0 (490 unit, 209 integration); `pnpm evals` product 310/310, pmm 350/350 (demo model). Each fix has a test that feeds a bad draft and expects a stop or a revert; each was seen failing on the old code first.
Measured offline on three saved research runs (no cost): the claim check drops 34 of 611 claims (5.6%); the ones looked at were altered quotes, figures the page does not have, and claims mixing two pages.
Deviations from SPEC/PLAN: the code repair step (D218 f) is not in the audit's fix list.
Not verified: no live run. How often the stricter checks send a draft back, and how the reader and writers follow the new prompt rules, are unknown until a paid run. CV tailoring has never run live (0 roles found in V8).
Cost so far: none for H1.
Needs from Manish before next phase: nothing. The Rillet and Mixpanel briefs at Gate 5 were written before these checks.

## H2 money (audit fixes): 2026-11-21
Status: complete in code; not deployed; not run against Razorpay or Apify
Built:
- I2, W8: `supabase/migrations/20261121000000_ledger_spend_fns.sql`; `packages/integrations/src/db/index.ts` (`ledgerSpend`, `campaignCostByVendor`, `userSpendSince`); `apps/web/lib/admin.ts`, `apps/web/lib/metrics.ts`.
- P4: `supabase/migrations/20261121000100_campaign_counter_fns.sql`; `trigger/src/counters.ts`; `trigger/src/workflow.ts`.
- I1: `VendorCall.noRetry` in `packages/integrations/src/base/call.ts`; `packages/integrations/src/research/apify.ts`; `packages/integrations/src/razorpay/index.ts`.
- W1: `startRazorpayCheckout` in `apps/web/lib/billing.ts`; the checkout route; "confirming" on `apps/web/app/onboarding/page.tsx`.
- I5: `storeRazorpaySubscription`, `handleRazorpayEvent`, `reconcileRazorpaySubscriptions` in `packages/integrations/src/billing/events.ts`; task `billing-reconcile` in `trigger/src/tasks/billing.ts`.
- W3: `apps/web/lib/cv-upload.ts`; the two CV routes; `CV_PARSES_PER_DAY` in `packages/core/src/caps.ts`.
Exit checks: `pnpm verify` exit 0 (494 unit, 229 integration). Each fix has a test that failed on the old code first.
Deviations from SPEC/PLAN: W8 is done for the money figures only; the admin metrics page still loads gates, messages and other tables whole and would be cut at 1,000 rows.
Open questions: Q66 (5 CV uploads a day).
Not verified: whether hosted Supabase caps a response at 1,000 rows (the local stack does); Razorpay's answer when a cancelled subscription is cancelled again; the "confirming" screen in a browser; the daily task on Trigger.dev.
Cost so far: none.
Needs from Manish before next phase: go to deploy. Staging needs migrations 20261121000000 and 20261121000100 before the new worker and site, or the budget check fails on its first call.

## H3 the user's work (audit fixes): 2026-11-21
Status: complete for what does not depend on H5; not deployed
Built:
- P7: `contactsWithUsersMessages` in `trigger/src/persist.ts`; the drafting loop in `trigger/src/workflow.ts`; the admin retry claim in `apps/web/app/admin/actions.ts`.
- W2: `supabase/migrations/20261121000200_one_open_campaign.sql`; `apps/web/lib/campaign-start.ts`; the campaigns route.
- P1: `supabase/migrations/20261121000300_company_stopped.sql` (`stopped`, `stop_reason`); Gate 3 stop and `applyGate4` in the pipeline.
- W7: `apps/web/lib/status-labels.ts`, `shownStatus` in `apps/web/lib/hold.ts`; dashboard, company page, admin pages.
- P5 (part): `supabase/migrations/20261121000400_campaign_failed.sql`; `recordRunFailure`; `adminCloseCampaign` and its button; dashboard and start messages.
Exit checks: `pnpm verify` exit 0 (497 unit, 241 integration); `pnpm build` exit 0 before the P5 screens (run again before deploy). P7, P1 and P5 were seen failing on the old code first; the W2 tests were written with the code.
Deviations from SPEC/PLAN: admin resume (P5) and "queued"/"retrying" (W7) moved to H5 (D221).
Open questions: Q67 (what the user can do after three unapproved briefs).
Not verified: none of the new screens or admin buttons has been seen in a browser.
Cost so far: none.
Needs from Manish before next phase: go to deploy (five migrations 20261121000000 to 20261121000400, then worker and site).

## H4 loud failures (audit fixes): 2026-11-21
Status: complete in code; not deployed
Built:
- D1, P6, W6: `packages/integrations/src/db/must.ts` (`must`, `found`, `soft`); two `no-restricted-syntax` rules in `eslint.config.mjs`; 91 writes and 117 reads changed across 40 files.
- O2: `trigger/src/stages/roles.ts` (`attempts`, `counts`, `rejected`, status `unknown`); `packages/integrations/src/jobs/apify.ts` (daily cap throws); `role_check_json` and audit row `roles.search` in the pipeline.
- O8: `apps/web/lib/report.ts`; the checkout, cancel, gate decision, Razorpay webhook, campaigns and CV parse routes.
Exit checks: `pnpm verify` exit 0 (507 unit, 241 integration); `pnpm lint` exit 0 with both new rules on; `pnpm build` exit 0.
Deviations from SPEC/PLAN: no sweeper for messages stuck in `sending` and no SQL functions for multi-step writes (D222).
Not verified: behaviour on a real database error in the hosted environment; Sentry receiving the reported errors (no DSN checked on staging in this session).
Cost so far: none.
Needs from Manish before next phase: go to deploy.

## H5 replay safety (audit fixes): 2026-11-21
Status: complete in code except "queued" and "retrying" on screen; not deployed; not run on Trigger.dev
Built:
- P2: `loadSavedProblems`, `saveProblems`, `openedGate` and the stage checkpoints in `runCompanyPipeline` (`trigger/src/workflow.ts`); `applyG5` changes only undecided messages; `research(..., { pick })`.
- P3: `resumeShortlist`, `nothingStarted` and conditional Gate 2 updates in `runCampaign`.
- Gates: `priorDecision` in `trigger/src/gate.ts` and `trigger/src/stores.ts`.
- P5: `adminResumeCampaign` in `apps/web/lib/admin.ts`, `resumeCampaignAction`, the button on the admin campaign page; `triggerCampaignRun` and `runner.startCampaign` take an idempotency key.
Exit checks: `pnpm verify` exit 0 (507 unit, 248 integration); `pnpm build` exit 0; evals pmm 350/350. The three replay tests and the gate test were seen failing on the old code first.
Vendor docs read first: Trigger.dev idempotency, errors and retrying, wait for token, how it works, tasks overview (2026-11-21).
Deviations from SPEC/PLAN: `runCompanyPipeline` is not cut into separate stage functions; the checkpoints sit in the one function. "queued" and "retrying" on screen (W7) not built.
Not verified: a real Trigger.dev retry or resume (the tests replay runs with an in-memory token service); whether a wait token's idempotency key is scoped to its run (the docs do not say; the gate lookup makes it not matter).
Cost so far: none.
Needs from Manish before next phase: go to deploy.

## H6 account deletion (audit fixes): 2026-11-21
Status: complete in code; not deployed
Built: `trigger/src/deletion.ts` (`removeFolder` paged and checked, `clearPersonalPayloads`); `supabase/migrations/20261121000500_deletion_keeps_touches.sql`.
Exit checks: `pnpm verify` exit 0 (507 unit, 249 integration). Both tests were seen failing on the old code first.
Deviations from SPEC/PLAN: none.
Not verified: deletion on the hosted project; copies of CV text in Langfuse traces and Sentry events are not removed (D224).
Cost so far: none.
Needs from Manish before next phase: go to deploy (six migrations now: 20261121000000 to 20261121000500), and go to push for H7.

## H7 push, CI and the staging deploy (audit fixes): 2026-11-21
Status: complete
Built: `e2e/full-cycle.spec.ts` (waits for "Approve messages" at Gate 5); `docs/runbooks/deploy-and-rollback.md` (CI green before a deploy; apply migrations one at a time).
Exit checks:
- Secret scan of the 107 unpushed commits (added lines, 19 patterns, env files): one hit, a placeholder key in a test. `git push origin build/v1`: a9f88ce..8ac7f59, then 8ac7f59..58197eb.
- `scripts/deploy-staging.sh check` at 8ac7f59: exit 0 (507 unit, 249 integration, build).
- CI run 44868436815 on 8ac7f59: failed at `pnpm e2e` ("timed out waiting for "Approve emails" on /app"). After the fix: `pnpm e2e` locally 1 passed (6.5 minutes); `pnpm verify` exit 0 (507 unit, 249 integration); CI run 44872305696 on 58197eb: success.
- Staging database: 21 migrations before, 27 after; no user had two open cycles; the three constraints, the index, the new column and the five functions were read back (functions: service role only); `ledger_spend()` answers 25.517707.
- Worker: `scripts/deploy-staging.sh worker` exit 0, "Version 20261121.1 was deployed" (before: 20261120.4).
- Site: `scripts/deploy-staging.sh site` exit 0, deployment dpl_4XgWvWWLk3SNDJ2DxPmJqyyRxS8j READY (before: dpl_2cJcdMepZ6WvVp8S3mqZGB4ec2Fx, the rollback target). `/` 200, `/login` 200, `/terms` 200, `/app` and `/admin` 307 to sign-in, an unknown brief link 404. Runtime log, first minutes: no errors (9 warnings, all one Sentry library notice).
Deviations from SPEC/PLAN: none (D226).
Not verified: any signed-in screen on staging (no sign-in link was requested: about 2 emails an hour); a pipeline run on worker 20261121.1; the free `research-diagnostic` task after the deploy; deciding Gate 5 for a run that started on the old worker (by reading, the decision code changed only in its error handling).
Cost so far: none.
Needs from Manish before next phase: Gate 5 review for Rillet and Mixpanel; Q66, Q67.

## Redo of the V8 drafts on the new worker (first real run on the new code): 2026-11-21
Status: complete; waits for Manish's test at Gate 5
Built: nothing new in this step. Deployed 4760a86 (D235 code, D236): worker 20261121.2, site dpl_2nwUjAAP3potkseYmWddEFX8yxZW.
Exit checks:
- `scripts/deploy-staging.sh check` at 4760a86: exit 0 (516 unit, 249 integration, build). CI run 44907128124: success, including the three account browser tests.
- `research-diagnostic` on worker 20261121.2: 13 passed, 0 failed (Apify limit: $95.90 left this month).
- The two waiting `company-pipeline` runs on worker 20261120.3 were cancelled; 9 draft messages and 2 waiting g5 gates were deleted (a guard in the query refused to run if any message was not a draft); the cycle's engine pin was cleared.
- Both runs replayed on version "latest": Rillet and Mixpanel reached `await_g5` in about 75 seconds each; both runs show "Waiting" on 20261121.2; the cycle is pinned to PMM 0.5.15.
- 12 new draft messages for four people (Rillet now has a lead as well as the recruiter, through the lead fallback of 0.5.14). No connection note mentions the brief, a document or a link; the message after acceptance does, as designed. The reviewer passed every set with notes and nothing unresolved.
Deviations from SPEC/PLAN: none.
Not verified: approving Gate 5, "I sent it", follow-up dates and reply tracking on staging (Manish's test); the hosted email templates for D235 are not changed.
Cost: $0.21 (Claude: writer 4 calls $0.0910, reviewer 7 calls $0.1211; Apify diagnostic $0.0016). About $0.053 a person.
Needs from Manish before next phase: his test at Gate 5; the hosted email templates.

## D237 on staging: the invitation's note is fixed wording and the user's choice: 2026-11-21
Status: complete; waits for Manish's test at Gate 5
Built:
- `packages/core/src/linkedin.ts`: `connectionNote` (the engine's wording filled in by code) and `noteIncluded` (the default by account type).
- `engines/pmm` 0.5.16 (`linkedin_outreach.note`); A18 (a18-v3) writes the message after acceptance and the follow-up only; A13 (a13-v12) reviews those two.
- `supabase/migrations/20261121000600_linkedin_note_choice.sql` (`profiles.linkedin_plan`, `outreach_messages.with_note`); `apps/web/lib/linkedin-note.ts`, the routes `api/outreach/[id]/note` and `api/profile/linkedin-plan`, `apps/web/app/app/linkedin-note.tsx`, the LinkedIn messages page.
- `e2e/linkedin-note.spec.ts`: a browser test of the question, the tick box and the tooltip, on a company seeded at the last review step.
Exit checks:
- `pnpm verify` at 574691f: 527 unit, 256 integration. `pnpm evals` (demo): pmm 370/370, product 330/330. `pnpm e2e`: 5 passed. CI runs on fc342bf and on 574691f (44923549685): success.
- `scripts/deploy-staging.sh check` at fc342bf failed twice on this laptop (1 and then 5 unit tests timed out at 5 seconds while the laptop was overloaded); the same 527 tests passed with a 30 second allowance, and CI was green, so the deploy went ahead on CI's result.
- Migration `linkedin_note_choice` applied on staging through the connector: 28 recorded, the latest is 20261121000600.
- Worker 20261121.3 deployed from fc342bf. Site dpl_C5EZudNRpfGjEZJUQ89AnC5HaVJE from fc342bf, then dpl_8rf6J353xcmU5UrnrrY1FxdCocTf from 574691f (two page fixes, below). `/` and `/login` answer 200, `/app` redirects to sign-in.
- The two waiting `company-pipeline` runs on worker 20261121.2 were cancelled; 12 draft messages and 2 waiting g5 gates were deleted (the guard found no message the user had approved, edited or ticked); the cycle's engine pin was cleared; both runs were replayed on version "latest". Rillet and Mixpanel reached `await_g5` within about two minutes; the cycle is pinned to PMM 0.5.16.
- 12 new drafts for the same four people. The four notes are the engine's wording, 107 to 136 characters; none says anything about the company's problems and none mentions the brief, a document or a link. The reviewer passed each set with 3 or 4 notes and nothing unresolved.
- The page was seen in a browser locally at 1280 and 390 px (screenshots during the browser test). That found two defects in the first deploy: the tick box only changed after the server answered, and on a phone the open tooltip ran 158 px past the screen edge. Both fixed test-first in 574691f.
- The full-cycle browser test failed locally with "No contact available this cycle": since D224 the "contacted" records of earlier runs outlive the deleted test user, and after two runs both demo contacts were blocked for 30 days. The test now clears its own leftovers. Not a product fault; CI starts from an empty database.
Deviations from SPEC/PLAN: SPEC does not describe a choice about the note; D237 records it.
Not verified: the new controls on staging in a browser (I cannot sign in there); LinkedIn's own monthly figure for notes on a free account; the research diagnostic was not re-run on worker 20261121.3 (only the message writer changed).
Cost: $0.17 (Claude: writer 4 calls $0.0757, reviewer 6 calls $0.0918). About $0.042 a person. Staging ledger total: $25.90.
Needs from Manish before next phase: his test at Gate 5; his word on the wordings and defaults (Q70); the hosted email templates.

## D238: LinkedIn asks "did they accept" before a reply: 2026-11-22
Status: complete; on staging since 2026-11-23; waits for Manish's second test pass
Built:
- `apps/web/lib/linkedin-flow.ts`: `linkedInStep`, the order of steps after an invitation is marked sent (did they accept, the message with the brief, a reply, the one follow-up).
- `apps/web/lib/outreach.ts`: `markReply` keeps the message with the brief when a reply comes before it went out, unless the reply is a no; `confirmFollowUp` lets that message be shown after a reply; two refusals say "invitation" for LinkedIn.
- `apps/web/app/app/linkedin-next.tsx`: one block used by the company's messages page and by Pipeline; a "They said no" link in `gate-actions.tsx`; the Pipeline page's first line speaks of LinkedIn when the search has only LinkedIn messages.
- Tests: `apps/web/test/linkedin-flow.test.ts` (6), four more in `apps/web/test/outreach.int.test.ts`, `e2e/linkedin-after-sent.spec.ts`.
Exit checks:
- Seen failing first: the early reply cancelled the message with the brief (`expected [ 'cancelled', 'cancelled' ] to deeply equal [ 'draft', 'cancelled' ]`); the browser test could not find "Did they accept your invitation?".
- `pnpm verify`: 533 unit, 260 integration (second run; in the first run one unrelated test, `engines-admin.int.test.ts` "releases a reviewed version, audits it, and production pins it", failed on a count with a time filter, then passed alone twice and in the rerun; cause not proven).
- `pnpm e2e`: 6 passed. The pages were looked at in screenshots at 1280 and 390 px.
- What Manish's test on staging showed, from the database: gate decided 18:50:58 UTC, run resumed 18:51:10, invitation marked sent 18:52:05, reply 18:53:39, at which point the old rule cancelled the message with the brief and the follow-up.
Deviations from SPEC/PLAN: SPEC 13 says a reply cancels pending follow-ups; on LinkedIn the message with the brief is now kept (D238).
- Deployed 2026-11-23 on Manish's word: secret scan of the four unpushed commits (no hits), push, CI run 45125175750 on 86fcb53: success, `scripts/deploy-staging.sh site`: dpl_5eJHCsxw3gDhP6hFjKABqXG6yZhi READY. `/` and `/login` answer 200; `/app` and `/app/pipeline` redirect to sign-in.
Not verified: the new pages on staging in a browser (I cannot sign in there). No evals run: nothing under `engines/` or `packages/agents` changed.
Cost: none.
Needs from Manish before next phase: his second test pass on Mixpanel.

## Fixes from Manish's second test pass (Mixpanel): 2026-11-23
Status: complete; on staging since 2026-11-23 08:05 UTC; waits for the rest of Manish's pass
Built:
- `apps/web/lib/data.ts`: `outreachFor` orders by kind, created_at, id, so people keep their place on the messages page; `latestGate`.
- `apps/web/lib/approval-state.ts`: `approvalState` (none, applying, slow); the messages page shows "Saving your approval" with self-refresh while the background run applies the approval.
- Tests: one more in `apps/web/test/outreach.int.test.ts`, `apps/web/test/approval-state.test.ts` (3), a second test in `e2e/linkedin-after-sent.spec.ts`.
Exit checks:
- From the staging database: gate decided 07:28:17 UTC, run resumed 07:28:28, messages approved 07:28:29; one "I sent it" at 07:29:44, for the first person's invitation; the decision listed the people in the opposite order to the page after the click.
- Seen failing first: `expected [ 'ben', 'ada' ] to deeply equal [ 'ada', 'ben' ]`; the browser test could not find "Saving your approval.".
- `pnpm verify`: 536 unit, 261 integration. `pnpm e2e`: 7 passed.
- D238 on staging, by Manish's account and his pasted page: after "I sent it" the card shows "Did they accept your invitation?", "They accepted: show the message" and "They said no", and no reply buttons.
Deviations from SPEC/PLAN: none.
- Deployed on Manish's word: secret scan of three commits (no hits), push, CI run 45134901874 on f46ff39: success, `scripts/deploy-staging.sh site`: dpl_8EZf8WTWWYuJuCS7DJge1YXcCvfb READY; `/` and `/login` answer 200, `/app` and `/app/pipeline` redirect to sign-in. With the new order the staging data lists the first person (invitation sent) before the second (approved), as at the review step.
Not verified: the two fixes in a browser on staging (I cannot sign in there); the "Saving your approval" state cannot show there until another company reaches the last review step. The rest of his pass (they accepted, the message with the brief, a reply, "They said no") had not been done when this was written.
Cost: none.
Needs from Manish before next phase: the rest of his pass.

## D239: sign-in with Google, or email and password; D240: the note wordings stand: 2026-11-23
Status: built and committed; not pushed, not deployed. Google stays switched off until Manish creates its OAuth client.
Built:
- `apps/web/lib/login.ts`: `passwordSignIn`, `passwordSignUp`, `requestPasswordReset`, `setNewPassword`, `loginErrorMessage`; the email-link request is gone. `packages/schemas/src/auth.ts`: `NewPassword` (8 to 72 characters).
- Pages: `/login` (sign in), `/signup` (new account; the home and pricing buttons go here), `/login/forgot`, `/auth/new-password`; `apps/web/app/login/actions.ts`, `password-form.tsx`, `auth-page.tsx`. A refused attempt keeps what was typed.
- `supabase/templates/recovery.html` and its config block; the unused sign-in link template is removed; local minimum password length 8; local sign-in rate limit raised to 300 per 5 minutes (CI runs the database tests and the browser tests against one stack).
- `engines/pmm` 0.5.17: the note wordings Manish did not write are no longer DRAFT (source line only).
- Docs: D239, D240, D241; Q70 and Q72 answered; SPEC auth row; BUILD_PLAN 0.6 and I6 notes.
Exit checks:
- Seen failing first: 25 of 31 unit tests (functions missing); the database test before the stack was reloaded (default "Reset your password" email with a /auth/v1/verify link; a 7 character password accepted).
- `pnpm exec vitest run --project rls supabase/tests/auth.test.ts`: 5 passed. A new account is signed in at once and nothing is emailed; a second account on the address, a wrong password and a short password are refused (user_already_exists, invalid_credentials, weak_password); the reset link goes to our callback with type=recovery, works from a second client, once.
- `pnpm verify`: 551 unit, 265 integration, exit 0. `pnpm evals --function pmm --mode demo`: 370/370; product: 330/330.
- Browser tests: `e2e/sign-in.spec.ts` 5 passed (new account lands on onboarding with no email; sign out and use another account; a second account on one address is turned away; "did you mean gmail.com?"; forgot password with the link opened in another browser; the new-password page without a link). Full suite once: 8 passed, 1 failed ("after approving, the page says it is saving": the button did not appear within its 20 second limit while the laptop was busy; it passed alone in 21 seconds; the limit is now the usual 60). The full suite has not been run again since that change.
Deviations from SPEC/PLAN: SPEC's auth row said email link, then Google once the domain exists; changed to match D239.
Not verified: Google sign-in against Google (no OAuth client exists); anything on staging; the page shown when the hosted project still asks for email confirmation (covered by a unit test only). The first browser run had two failures that were the test's own: it matched the empty alert element Next.js keeps on every page.
Cost: none.
Needs from Manish before next phase: on the hosted Supabase project, "Confirm email" off and minimum password length 8; the "Reset Password" email template; a Google OAuth client and NEXT_PUBLIC_GOOGLE_SIGNIN=true on the site; then his word to deploy.

## D241: a designed frontend on every page a user sees: 2026-11-23
Status: built and committed (5d21849); not pushed, not deployed. Waits for Manish's word to deploy and his walk-through.
Built:
- `apps/web/app/globals.css`: every colour, the typeface (Geist, through next/font) and the corner radius, with five state colours (needs you, running, done, failed, idle). `apps/web/components/blocks.tsx` (was ui.tsx): Card, PageTitle, Pill, StatusPill, MessagePill, Callout, Person, Stat, Empty, StageTracker, ButtonLink. `apps/web/components/ui/`: shadcn/ui button, badge, input, textarea, label, separator, skeleton, sheet (D9).
- `components/app-shell.tsx`: a sidebar on wide screens, a top bar with a menu on phones. `components/company-nav.tsx`: Brief, Roles and CV, Messages as tabs. `components/brief-body.tsx`: a brief as its reader sees it, used on the company page and on the public brief page.
- Every user-facing page restyled: home, pricing, terms, privacy, sign in, create account, forgot and new password, link error, not found, onboarding (four steps always visible, the later ones dimmed with what they wait for), dashboard, shortlist, company brief, roles and CV, messages, Pipeline, settings, loading and error states. Admin pages were left alone.
- `apps/web/lib/status-labels.ts`: `Tone` and `MESSAGE_STATUS` ("Ready to send", "Sent" and so on, where the page used to print "| draft").
- Browser tests: `shot()` saves each page at desktop and phone width when SCREENS names a folder; `E2E_BUILD=1` runs the tests against a built site; CI now uses it. `createAccount` signs in or tries again when the form says the sign-in service was too slow.
Exit checks:
- Seen failing first: the two status tests in `apps/web/test/hold.test.ts`, and the sign-in-again message in `login.test.ts`.
- `pnpm verify`: 554 unit, 265 integration, exit 0. Lint clean.
- `E2E_BUILD=1 pnpm exec playwright test` with SCREENS set: 9 passed in 4.3 minutes (full cycle 1.2 minutes). 43 pictures in `preview/frontend-2026-11-23/` (local, not in git), looked at by Claude Code at 1280 and 390 px.
- In development mode on this laptop (load 12 to 35 from other programs) the suite never passed in one run: each run lost one or two tests to a time limit while a page was being built for the first time (a new page took up to 2 minutes). Each of those tests passed alone. Three runs did not start at all (the site was not up within 10 minutes).
Deviations from SPEC/PLAN: SPEC section 6 lists react-hook-form and Tiptap; neither is used (the forms and editors are as they were). The kit's command line tool now installs Base UI, not Radix; D241 lists the packages.
Not verified: the pages on staging; Google's button against Google; CI on the new commits (not pushed); the top-level error page and the not-found page in a browser; dark mode does not exist.
Cost: none.
Needs from Manish before next phase: his word to deploy, then his walk-through of the pages.

## D239, D240 and D241 on staging: 2026-11-24
Status: complete; on staging since 2026-11-24 06:05 UTC on Manish's word ("yes go ahead and deploy")
Built: nothing new. Deployed commit 0a0eb26: the new sign-in, engine 0.5.17, the designed frontend.
Exit checks:
- Secret scan of the seven unpushed commits (4,653 added lines): two hits, both the made-up password in `apps/web/test/login.test.ts`; no env file in the change.
- Push f46ff39..0a0eb26. CI run 45336208609: success in 7m40s (554 unit, 265 integration, `pnpm build`, `E2E_BUILD=1 pnpm e2e`: 9 passed in 1.5 minutes). The first CI run on the new sign-in, the new pages and the built-site mode.
- `scripts/deploy-staging.sh worker`: version 20261124.1 (before: 20261121.3). `scripts/deploy-staging.sh site`: dpl_6y176wQzA6xxFxyAAVXhRbihoKNT READY (before: dpl_8EZf8WTWWYuJuCS7DJge1YXcCvfb at f46ff39). No migration.
- On https://project-x-staging-rose.vercel.app: `/`, `/pricing`, `/login`, `/signup`, `/login/forgot`, `/terms` answer 200; `/app`, `/app/pipeline`, `/onboarding` redirect to sign-in; `/auth/new-password` redirects to `/login/forgot`; an unknown address answers 404. `/login` shows "Sign in to Project X" and "Forgot password?" and no "Email me a sign-in link"; no Google button (the switch is off until Manish's OAuth client exists). Vercel reports no runtime errors in the hour after the deploy.
Deviations from SPEC/PLAN: D242: the frontend is accepted for the paid test as it stands; the design is revisited after the paid test and hosting.
Not verified: any signed-in page on staging (I cannot sign in there); a sign-up or a password reset on staging (the hosted project still has "Confirm email" on and its default templates); Google sign-in; the health check on worker 20261124.1 (not run).
Cost: none.
Needs from Manish before next phase: the Google OAuth client and the two Supabase settings (D239); his yes to the paid end-to-end run (V10) and its cost.

## Google sign-in switched on for staging: 2026-11-24
Status: the button is live; a real Google sign-in has not been done by anyone yet
Built: nothing new. `NEXT_PUBLIC_GOOGLE_SIGNIN=true` added to the Vercel project's Production settings (a plain switch, not a key) and the same deployment rebuilt, after Manish said his Google setup was complete (step C of the steps given to him).
Exit checks:
- `vercel redeploy` of dpl_6y176wQzA6xxFxyAAVXhRbihoKNT: dpl_25zQBc4BHW5Tu2X2TGnP3YPXMKhf Ready, aliased to https://project-x-staging-rose.vercel.app. Same commit (0a0eb26).
- `/login` and `/signup` on staging show "Continue with Google".
- Supabase's `/auth/v1/authorize?provider=google` answers 302 to accounts.google.com with a client id and redirect_uri https://jhgplzqribwkdljmieli.supabase.co/auth/v1/callback, scopes "email profile".
- Supabase's public `/auth/v1/settings`: providers email and google on, sign-ups allowed, `mailer_autoconfirm` false ("Confirm email" is still on).
- After Manish turned off "OTP and magic link sign-in" in the dashboard: made-up links of type signup, recovery, magiclink and email sent to `/auth/v1/verify` are all refused the usual way (otp_expired, "Email link is invalid or has expired"), not as disabled.
- Earlier the same day, after he added a second owner to the Supabase organization: a made-up brief lookup through the site answered 200 and a made-up reset link was refused as otp_expired, both seen in the project's API log with the site's keys accepted; 1,369 successful worker requests in 24 hours.
Deviations from SPEC/PLAN: none.
Not verified: a Google sign-in end to end; whether an existing account made with an email link is joined to a Google sign-in on the same address; whether asking for a "Forgot password?" email still works with "OTP and magic link sign-in" off; the minimum password length on the hosted project.
Cost: none.
- Done by Manish at 07:44:59 UTC: "Continue with Google" with his test account landed on his existing dashboard (his screenshot: Rillet and Mixpanel, 5 messages sent, 3 replies, on the new pages). From the staging database: that user now has the sign-in methods email and google, last sign-in 07:45:01 UTC, and there are still two accounts, so the Google sign-in was joined to the existing account. This closes two of the items under "Not verified" above.
Needs from Manish before next phase: his yes to the paid run.

## V10 preparation: account deletion run on staging, health check: 2026-11-24
Status: complete; the paid run can start
Built: nothing new.
Exit checks:
- Manish pressed "Delete my account" for the minimanishtic test account at 08:25:30 UTC (D243). Step 1 seen in the staging database: deletion_requested_at set, the search closed, one "account.deletion_requested" row.
- `account-deletion` started by hand from the Trigger.dev test page (run run_06h0pctdfqc8aqk32lghbe1da2, worker 20261124.1): completed in about 9 seconds, output lists one deleted user. Afterwards in the database: 1 account, 1 profile, 1 subscription, 1 search (12 companies) left; 0 files under the deleted user's folders; audit row "account.deleted" at 08:37:21 UTC with files_removed 3, agent_runs_cleared 84, audit_rows_cleared 26; 5 contact_touches kept; the usage ledger still totals $25.90. First real run of account deletion on staging.
- `research-diagnostic` on worker 20261124.1 (run run_06h0pd3gdcge2g61evmfqm2va2, 1 minute 32 seconds): 13 passed, 0 failed. Apify token accepted, $91.49 of its monthly limit left, two actor runs at $0.0001 each; Wayback, SEC EDGAR and Hacker News answer; Claude key accepted; limits $15 of Claude per search and $3 of Apify per company.
- Anthropic balance by Manish's paste: $96.58.
Deviations from SPEC/PLAN: none.
Not verified: Razorpay's own record that the deleted account's test subscription is cancelled (the job cancels before it deletes and stops on a failure; it completed).
Cost: about $0.0002 of Apify for the health check.
Needs from Manish before next phase: sign up again with Google as the fictional candidate and start the search (D244).

## FB4, the CV step (D245): 2026-11-24
Status: complete locally (commit dd26493); not pushed, not deployed
Built:
- The word check is fair to punctuation, hyphenated line breaks and a word glued to a number: `packages/core/src/facts.ts` (`matchWords`, `tokenCoverage`).
- PDF text joined by position on the page: `packages/docs/src/ingest.ts` (`pageText`, `separator`), with a made-up two-column PDF in `packages/docs/test/fixtures.ts`.
- A line that fails twice is left out and the CV is kept: `dropUnverified` in `packages/agents/src/a1-profile-parser.ts`.
- What is saved and said: `trigger/src/cv.ts` (`leftOutMessage`, `CV_READING_FAILED`, `cvReadingCrashed`), `trigger/src/tasks/cv.ts` (team alert, onFailure).
- The page: `apps/web/lib/onboarding.ts` (`setupSteps`), `apps/web/app/onboarding/page.tsx`; the guard in `apps/web/lib/campaign-start.ts`.
Exit checks:
- `pnpm verify`: typecheck and lint clean; 584 unit tests and 274 integration tests passed (30 and 9 more than before).
- `pnpm evals --function pmm --mode demo`: 370/370 checks passed, 0 pipeline errors (evals/reports/2026-11-24-12-16-pmm-demo.md).
- `E2E_BUILD=1 pnpm e2e`: 11 passed in 2.8 minutes, two of them new (e2e/cv-background.spec.ts); those two were run again after a wording change: 2 passed.
- Manish's file, read locally with the product's own code (read-only, nothing stored): year glued to a job title in 3 places before, 0 after; the three lines the check rejected on staging now score 1.00 with no number missing; 3 years that were hidden inside glued words are visible to the numbers check again.
- The two fictional CVs (fixtures/cv/pmm-senior.pdf, pmm-launch.pdf) give exactly the same text as before, so recorded fixtures and evals are untouched.
Deviations from SPEC/PLAN: profiles.cv_error is also used, with status "parsed", for the note about parts left out (D245); no migration.
Not verified: the real model reading his real file after the fix (needs the deploy and his upload); that a team alert from the worker arrives (whether N8N_ALERT_WEBHOOK_URL is set on the staging worker is not checked); Trigger.dev calling onFailure for this task in practice. The server log line "The destination stream closed early" appears in the browser run during the full-cycle test; the last green CI run before this change (45336208609) has it too.
Open questions: Q75 (which CV the paid run uses), Q76 (where "keep the CV" ends and "fail the reading" begins).
Cost: $0 (no model or vendor call).
Needs from Manish before next phase: his word to push and deploy the worker and the site to staging; then he uploads again and run 1 continues.
