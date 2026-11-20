# JOURNAL: session log
Append-only, newest entry at the top. One entry per session, 10 lines at most. Point to D-numbers and Q-numbers instead of restating them.

## 2026-11-20 · Contacts without Apollo built; V8 reaches Gate 5 with LinkedIn drafts (D208 to D213)
- Did: Manish's rulings: no Apollo for now (D208), customers are job seekers anywhere (D209), no location limit and no legal gate (D210), LinkedIn contacts design (D211). Built L1 to L8 test-first (migration, contact picking by channel, people saved from research plus a people-only lookup, A18 LinkedIn writer, PMM engine `linkedin_outreach`, contacts stage, workflow path with restart at the contacts step, Gate 5 and pipeline screens). L9 on staging: migration, deploys, diagnostic. Both vendor keys on the worker were dead; Manish replaced them (Q61). Added a free Claude key check to the diagnostic (13 checks). Three Rillet reruns exposed the reviewer: fixed its rules, moved it to the mid tier, made review graded (D213). Rillet and Mixpanel now wait at Gate 5 with LinkedIn drafts.
- Changed: supabase/migrations/20261120000000; packages core, schemas, engines, agents (a18, a13, critics), integrations (claude verifyKey, db follow-ups and checks); trigger (persist, collectors, stages/linkedin-contacts, workflow, send, deps, diagnostics, key-shape); apps/web (outreach and pipeline pages, lib, labels); engines/pmm 0.5.13; BRIEF User line, SPEC, SETUP_CHECKLIST, terms page; DECISIONS D208 to D213; QUESTIONS Q58 to Q64. pnpm verify last run: 419 unit, 206 integration; evals PMM 330/330, product 290/290. Worker 20261120.3.
- Learned: a campaign is pinned to its engine version; the pipeline could not restart mid-company before L7; a plain rerun would have cost about $4 a company; the first live outreach run showed that pass or fail on any reviewer objection drops sound drafts, and that the reviewer needs to be told who the recipient is and whose result the "win" is; A11 does not map informal LinkedIn headlines to lead roles (Rillet got a recruiter only, Q64); a dashboard edit of a Trigger.dev variable applies without a redeploy; the Mac sleeping mid-run makes integration tests time out (run verify under `caffeinate -i`); checks that read local env files are blocked for Claude Code.
- Next: Manish signs in to staging as the V8 test user and reviews Gate 5 for Rillet and Mixpanel (V9); answers Q63 (show imperfect drafts and reviewer notes), Q64 (informal titles as leads), Q62, Q57; then the V8 findings list, the landing page (C4) and brand and domain (I5).
- Spend: $0.48 on staging (Claude $0.26 in 23 calls, Apify $0.22), from the usage ledger. No local paid runs.

## 2026-10-29 to 2026-10-30 · Research engine in the pipeline, V8 on staging, pricing (D204 to D207)
- Did: size tests (Common Room, Gong, Vanta with a new CV, all passed the critic first time, about $4 a brief from scratch). Source fixes (Wayback CDX, YouTube and X discovery by search, absence wording). Engine integrated into the pipeline with cached research and mixed quality (D204). V8 on staging: gate emails made best effort (D205); Apify monthly limit hit, fixed with a preflight, fail-loud and a diagnostic task (D206); clean rerun of Rillet and Mixpanel, briefs approved, then Apollo 403 stopped both at contacts. Shortlist decisions moved into each card (D207, not deployed). Pricing discussion and a break-even model (Q57); finishing V8 (Q58).
- Changed: research free sources, tools, collectors, layers, apify runner; schemas (CachedResearch, assignment review); workflow, engine-run, deps, notify, diagnostics task; company page, shortlist UI; new fixture CV Priya Raman; DECISIONS D204 to D207; QUESTIONS Q57, Q58; handoff docs/handoffs/2026-10-30-v8-pricing.md. pnpm verify last run: 381 unit, 189 integration; evals PMM 290/290, product 250/250.
- Learned: Apify's account limit makes every actor return 403 and research silently degrades unless checked; Resend without a verified domain only delivers to the owner; Apollo's API needs a higher plan; reuse alone cannot reach 70% margin at $99 without the Batch API.
- Next: Manish decides Q57 and Q58; then the V8 findings list in the handoff; deploy ff7cd94; push build/v1 on his go.
- Spend: Claude $10.07 in four size tests (Databricks resume, Common Room, Gong, Vanta) plus $10.19 in V8; Apify $3.18 in size tests plus $1.35 in V8; diagnostics a few cents. Manish's console showed $48.50 left after a $49.93 top-up.

## 2026-10-23 to 2026-10-26 · C3, C9, demo run, pipeline fixes; staging live (D161 to D175)
- Did: V8 cost approved (D161). C3 built (D162); fictional PMM CV approved (D163); free local demo run (docs/audits/2026-10-23-pmm-demo-run.md). Pipeline review fixes D164 to D172 (role check at shortlist, one review queue, effort scoreboard, never-sends copy, follow-up timing, D7 blocks Gate 5, Q16 title words, no role fallback; PMM engine 0.5.6). Staging: Supabase in a new account, us-east-2, 16 migrations (D173); Trigger.dev project (D174); Vercel project, 29 settings pushed to Vercel and Trigger.dev, both deployed, runbook checks passed, first test-mode checkout activated through real webhooks (D175). New free Langfuse and Sentry accounts. pnpm verify: 284 unit, 186 integration.
- Changed: onboarding, shortlist, notify, outreach, app scoreboard, PMM engine, trigger.config, scripts/check-staging-env.mjs, scripts/staging-env-plan.mjs, DECISIONS D161 to D175, STATE.
- Learned: Trigger.dev's env import API takes a name-to-value record, not the array its docs show, and drops TRIGGER_SECRET_KEY (the worker runs without it). `vercel api` rejected an array body; one variable per call works. Deploying from `git archive` keeps .env and untracked files off Vercel. Pasting long commands into the terminal breaks them; run them from Claude Code or as pnpm scripts.
- Next: V8 paid live run on staging on Manish's go (check DEV_MAX_LLM_USD there first); brand and domain; push build/v1.
- Spend: none (no paid LLM runs; Razorpay test mode)

## 2026-10-20 (late) · Live-run path and hosting setup started (D159, D160)
- Did: agreed the path to the first live PMM run (D159): C3, fictional PMM CV, a free local demo run, then the paid live run on the Vercel domain. Pushed build/v1 to the private GitHub repo (fc06ff4) after a secret scan. Tried to create the Supabase staging project: refused because of overdue invoices on the minimanishtic organization; nothing created. Checked Vercel: no project yet. Answered the Supabase plan question: Free for staging and tests, Pro before paying users (D160).
- Changed: docs only: DECISIONS D159, D160; BUILD_PLAN I2, I3 notes; STATE.
- Learned: Supabase Free pauses after 1 week of inactivity and has no daily backups; C3 is a prerequisite for any PMM run through the app.
- Next: C3, then C9 (fictional CV for review), then the local demo run; infra once Manish settles the invoices and logs in to Trigger.dev.
- Spend: none

## 2026-10-19 to 2026-10-20 · PMM only; C1, C5, C2 built; PMM engine fully founder-reviewed (D143 to D154)
- Did: PMM only, BD deferred (D143). C1 deployed env check (D137). C5 concierge hold, then no concierge review by default (D144), gates never time out (D145), approvals need an active subscription, manual 30-day activation for any user (D146). Courageous Careers guide items added, engine 0.4.0 (D147). C2: engines bundled into the code, admin release page (D148). Review checklist /admin/engines/review (D149); Manish reviewed every release-checklist item and all 12 open values; his notes went into the playbook as Part 3 with subagent research on layoffs and cold-email hooks (D150); Q50 to Q53 decided (D151, D154); engine 0.5.4: every checklist item and all 12 open values reviewed (D152, D153, D155, D156). Opt-out line removed everywhere (D154). After an offline round: code checks on email subject and plain text (D157); brief shared as a link /b/<token> instead of an attachment, which had never worked (D158). pnpm verify: 262 unit, 181 integration; PMM evals 290/290, product 250/250 (demo model); final verify 266 unit, 184 integration.
- Changed: core env, notify, gates, billing, admin, edits, engines package and bundle script, engine_reviews table, PMM engine and templates, outreach writer and critic, send, SPEC 15, playbook Part 3, DECISIONS D143 to D154, QUESTIONS Q46 to Q53. Migrations 20261020000000, ...0100, ...0200 applied locally only.
- Learned: two of my integration tests wrote to real local data: the review test deleted Manish's funding verdict (restored from audit_log, test fixed) and the release test released PMM 0.5.2 locally once no drafts were left (row deleted, test fixed). The checklist's "Still to review" hid needs-change items (fixed; two verdicts recorded from chat with a note). The Trigger.dev CLI is not logged in, so additionalFiles was not proved; bundling was used instead.
- Next: C9 (live-run --engine pmm, fictional PMM CV for Manish to review), then V8 live run on his yes; C3, C4, C6 to C10. Manish: V8 yes on about $6 to $8, I2 hosted Supabase staging, brand and domain, Razorpay Q42.
- Spend: none (no paid runs; research subagents used Claude Code's own web search)

## 2026-10-14 (evening) · v1 audit (report only) and Manish's rulings (D131 to D142)
- Did: applied rulings on segments and gates: BD replaces partnerships (D131); BD page gated by research, engine and fixture run (D132); copy-and-send is v1, Gmail post-v1 (D133); no expert gate (D134). Ran the v1 audit with three read-only subagents and re-checked key claims in code: docs/audits/2026-10-14-v1-audit.md; critical path in BUILD_PLAN (D135). Then Manish approved it with C5 moved up (D136) and ruled Q44 preview then staging (D137), Q43 engines/bd_b2c archived (D138), Q45 sign in, pay, CV (D139), Trigger.dev additionalFiles proved by a local build or YAML bundled (D140), BD proof of work one page about 450 words (D141), BD page wording (D142). BD research saved and committed. First live PMM run prepared, not run.
- Changed: docs only: BRIEF, BUILD_PLAN, DECISIONS D131 to D142, QUESTIONS (Q22 note; Q43 to Q45 opened and answered), audits/2026-10-14-v1-audit.md, research/bd-playbook-research.md, STATE.
- Learned: PMM cannot be onboarded (function fixed to product in UI, API and DB); production pins released engines only and nothing releases one; concierge hold still emails the user; follow-ups lack copy and "I sent it"; engines/ read from disk probably fails in a deployed worker (not verified).
- Next: C1 (deployed env check incl. FIXTURE_MODE=off in preview), then C5, then C2 onward; Manish: I2 hosted Supabase staging, brand and domain, BD review notes.
- Spend: none

## 2026-10-14 · Billing launch path; webhook acknowledged then processed (D128 to D130)
- Did: put the "Before launch" items into an ordered S.3 launch path in BUILD_PLAN (D128, reordered by D130); reported on webhook reply time; built Option A (D129): the route verifies and starts the Trigger.dev task `razorpay-event` (idempotency key razorpay:{event_id}, global scope); processing moved to @app/integrations/billing/events with an 8 s limit per Razorpay call, no inline retries, Trigger.dev retries; `pnpm webhook:timing`; runbook docs/runbooks/vercel-test-deploy.md. Local check 5/5 through route and worker. pnpm verify: 248 unit, 163 integration passed.
- Changed: apps/web billing lib, Razorpay webhook route, runner; packages/integrations (billing/events, razorpay timeout, trigger adapter); trigger task and billing-events; local worker; scripts/webhook-timing.ts; docs BUILD_PLAN, DECISIONS D128 to D130, billing summary, runbook.
- Learned: a raw idempotency key defaults to run scope in Trigger.dev SDK 4.3.1+, so the scope is explicit; Vercel Standard Protection leaves the production domain public but protects generated deployment URLs; NEXT_PUBLIC_SUPABASE_URL defaults to localhost and is not in the deploy boot check; a staging boot needs all 17 keys, including ones unrelated to billing.
- Next: Manish deploys with test keys to <project>.vercel.app (runbook); then the unauthenticated check and the 20-request timing; then point and re-enable the test-mode webhook; Q42 when Razorpay answers ticket 21372582; cancel sub_TnMqF1Gs3HK6Q7 by about 16 Oct.
- Handover: next session runs the v1 audit (docs/handoffs/2026-10-14-v1-audit.md, saved verbatim). The test-key deploy (D130 step 2) is on hold until the audit is done.
- Open items: Razorpay ticket 21372582 (Q42) waiting on reply, with two follow-up questions to add (card statement descriptor for US cardholders; whether retries go to an updated webhook URL); cancel sub_TnMqF1Gs3HK6Q7 after Razorpay replies, or by 16 Oct; test-mode webhook off or failing until the deploy (D130 step 4); DECISION-NEEDED: full staging (all 17 keys) vs APP_ENV=preview, decide during the audit.
- Spend: none

## 2026-10-13 (afternoon) · Billing follow-ups: activation, renewal, pending access
- Did: confirmed the first run never went created -> active by webhook (activation events hit a dead tunnel); second run with card 5312: created -> active from live webhooks (11:05 UTC); renewal via 'Charge this now' created a payment that stayed authorized, so subscription pending (Q42, Razorpay ticket 21372582). Access kept while pending, removed at halted (D126). Webhook card.network is 'MC', so the Amex check accepts short codes (D127). Real webhook and active-subscription fixtures with placeholders. Q41 notes customer_notify off as an option.
- Changed: packages/core access rule, apps/web billing and settings, trigger workflow, razorpay adapter (isAmex), webhook route (local-only capture), fixtures/razorpay/recorded, tests; DECISIONS D126, D127; QUESTIONS Q41, Q42.
- Learned: Razorpay retries a webhook when the first answer is slow (dev server warm-up, about 14 s); duplicates were skipped. Test subscription sub_TnMqF1Gs3HK6Q7 is left pending for Razorpay's team; not cancelled.
- Next: wait for ticket 21372582; cancel sub_TnMqF1Gs3HK6Q7 when support is done (or by about 16 Oct); push after Manish confirms.
- Spend: none (Razorpay test mode)

## 2026-10-12 to 2026-10-13 · Razorpay test-mode run
- Did: Q39/Q40 closed (Razorpay support), Amex flag (D123), fee breakdown (D124), Q41 brand question; cloudflared quick tunnel; plan created in test mode (plan_Tn0ohQ8rI7gURa); end-to-end run on sub_TnLbPkryr2vw5q: first $99 USD payment captured (international), webhooks verified and processed, failed renewal -> past_due (no access), cancel -> canceled via webhook. Cancel for failed renewals fixed (D125). pnpm verify: 236 unit, 163 integration passed.
- Changed: apps/web billing lib, settings, admin, pricing copy; razorpay adapter (payment card network); migrations 20261012000100 (local only); scripts/razorpay-e2e.ts; fixtures/razorpay/recorded; DECISIONS D123 to D125; QUESTIONS Q39 to Q42.
- Learned: the mock bank page is a pop-up that waits for Success/Failure; quick tunnels die overnight (URL changes, update the dashboard); events sent to a dead URL are not resent by changing it; test mode would not simulate a successful renewal (Q42); raw subscription responses include customer_email and customer_contact (redacted in fixtures; the app does not store them); Razorpay texts the customer on subscription events (customer_notify).
- Next: Q42 with Razorpay support; Q41 brand; then a live-mode check before launch.
- Spend: none (Razorpay test mode)

## 2026-10-12 · S.3 Razorpay billing, test mode
- Did: read Razorpay docs (USD plans and international cards supported once international payments are enabled; settlement in INR); built RazorpayAdapter behind a BillingProvider interface, checkout, signed and deduped webhooks, cancel at period end, deletion cancel, manual 30-day concierge activation, create-plan script (D122). pnpm verify: 233 unit, 160 integration passed.
- Changed: packages/integrations (billing, razorpay), apps/web billing lib, routes, settings, admin; trigger deletion; core env and idempotency; migration 20261012000000 (local only); fixtures/razorpay (doc-shaped, not recorded live); SPEC, BUILD_PLAN S.3, DECISIONS D122, QUESTIONS Q39, Q40.
- Learned: no manual admin activation existed (only a local-dev stand-in); the FAQ's card-type list names only Indian banks, so foreign-card recurring is not verified (Q39); in zsh an unquoted $files is one argument (use xargs -0 with vcommit).
- Next: Manish adds test keys, enables international payments, runs pnpm billing:create-plan, sets up the webhook; then one test-mode subscription end to end.
- Spend: none

## 2026-10-08 · Q36 to Q38: contacts, brief headings, proof-of-work length
- Did: up to 2 contacts per company (caps 2 per company, 30 per cycle), PMM picks one lead plus the recruiter (D119); A8 writes point-first headings per brief section (D120, a8-brief-v2); BRIEF and SPEC say proof-of-work length is set per engine (D121). PMM engine 0.3.0. pnpm verify: 220 unit, 148 integration passed; demo evals pmm 270/270, product 230/230, bd 230/230.
- Changed: core caps, schemas (contact role and mix, brief headings), agents A8/A11/demo, trigger stakeholders, web editor and edits, engines/pmm, docs BRIEF/SPEC/BUILD_PLAN/DECISIONS/QUESTIONS.
- Learned: pickContacts never used its min option; the product engine now caps at 2 contacts (was 3) as Manish asked for every engine.
- Next: expert answers; PMM engine approval before any live run; A1 checker fix.
- Spend: none (demo evals only)

## 2026-10-08 · PMM 0.2.0: PR gap-fill, KB brief layout, stakeholders by stage
- Did: added PR (Q34 closed, D112 citation checked in PR); PMM engine 0.2.0: kb_brief layout (800-1,000 words, note, template by level; D118), stakeholders by stage and lane (D116), exclusion guards (D117), H5/H6/H7/H12, first-message target, 4 critic criteria. pnpm verify: 216 unit, 148 integration passed; demo evals pmm 270/270, product 230/230, bd 230/230.
- Changed: packages/schemas (assignment layouts, engine assignment/stages/guards), agents (A8 brief writer, A11 targets, A13 a13-v3, demo), core prefilter, trigger workflow and stakeholders, docs PDF, web editor and edits, evals; engines/pmm/*; DECISIONS D116 to D118; QUESTIONS Q35 closed, Q36 to Q38 opened.
- Learned: KB §Q6 already covers H1-H4 and H8-H10; H11 and H13 conflict with KB; 10 PR vs KB conflicts listed in engines/pmm/GAPS.md. KB §Q8 section 2 'What you do well' is the company's strength (KB example line 1170), not the candidate's; the old templates had it backwards.
- Next: Manish answers Q36 to Q38; expert answers; PMM engine approval before any live run.
- Spend: none (demo evals only)

## 2026-10-08 · Handoff 2026-10-08: PMM source conflicts decided
- Did: applied the claude.ai handoff of 2026-10-08: D107 to D115 logged, Q27 to Q33 closed; engines/pmm 0.1.1 (role-family exclusions, growth not main, pricing only as questions, Director 30-60-90 for interviews only, two follow-ups); vcommit.sh stages tracked files plus named files and stops on untracked ones.
- Changed: docs/DECISIONS.md, docs/QUESTIONS.md (Q34, Q35 opened), engines/pmm/{engine.yaml,GAPS.md,INTERVIEW.md,CHANGELOG.md,templates}, scripts/vcommit.sh.
- Learned: docs/research/pmm-practitioner-research.md (PR) is not in the repo or on disk (only KB copies in ~/Documents), so the PR gap-fill and README entry wait (Q34); D113 changes the shared assignment model (450 cap hardcoded in A8, web editor, PDF, evals), so the design waits for Manish (Q35).
- Next: Manish provides PR and answers Q35; then the PR gap-fill and the D113 code change, fixture mode only.
- Spend: none (demo evals only)

## 2026-10-08 · PMM engine research-only draft; repo moved to ~/Project X
- Did: copied the niche report, PMM research and its PDF into docs/research/; drafted engines/pmm 0.1.0 (BUILD_PLAN S.1) with every rule cited; demo evals for pmm, product and bd 190/190; moved the repo to ~/Project X.
- Changed: engines/pmm/*, scripts/gen-pmm-evals.ts, packages/schemas (pmm function, engine assignment_critic_rules), A13; DECISIONS D103 to D106; QUESTIONS Q27 to Q33 opened; CLAUDE.md and START_HERE.md reference paths.
- Learned: the PDF is an export of the Markdown research; KB promises a "Part 2" (HR/recruiter view) that no file contains; the "interview" file Manish added was a duplicate of the research, not expert answers (deleted); vcommit.sh stages everything (git add -A), which committed that duplicate once.
- Next: expert answers into docs/research/interviews/<date>-<role>.md; Manish decides Q31/Q32 before any live PMM run.
- Spend: none

## 2026-10-07 · Handoff 2026-10-07: billing, US only, one working loop
- Did: applied the claude.ai handoff of 2026-10-07; added the docs-only verify rule first and committed the pending STATE, Q25/Q26 and journal edits under it; checked Q15 on the deprecations page.
- Changed: CLAUDE.md (one working loop, docs-only verify rule), SPEC.md, BUILD_PLAN.md (Segment test S.1 to S.6), DECISIONS.md (D98 to D102; D13 and D52 annotated), QUESTIONS.md (Q23, Q25, Q26 closed; Q15 updated).
- Learned: Haiku 4.5 is Active, retirement "not sooner than 2026-10-15", no notice yet (at least 60 days' notice); 7 small-tier agents use it (A1, A2, A4, A5, A9, A11, A13).
- Next: Q21, Q22, Q24 and the expert answers from Manish; A1 checker fix; Razorpay when the billing prompt arrives.
- Spend: none

## 2026-10-07 · Project memory setup and first claude.ai handoff
- Did: created BRIEF.md, STATE.json, JOURNAL.md and docs/research/ (index, interviews/); added the session routine and BRIEF/STATE imports to CLAUDE.md; applied the handoff for 2026-10-05 to 2026-10-07.
- Changed: CLAUDE.md ("DRAFT: needs expert input"), DECISIONS.md (D93 to D97; D89 superseded), QUESTIONS.md (Q21 to Q24 opened). No journal or state file existed to migrate.
- Learned: the two research files BRIEF cites are not in the repo yet; the local usage_ledger holds test rows, not real spend; Product is still the only function in the onboarding picker while BRIEF says it stays hidden (see Q23); BRIEF conflicts logged as Q25 (Razorpay vs Stripe) and Q26 (US only vs US and India). pnpm verify timed out under machine load (load avg 10 to 22, other apps), so the STATE commit is pending.
- Next: Manish adds the research files and answers Q21 to Q24; PMM engine from expert answers (D96).
- Spend: none
