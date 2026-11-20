# Codebase audit, 2026-11-20

Asked for by Manish: study the whole codebase, map the workflow and design end to end, and say what must improve for this to be production grade and not a "vibe coded" app.

## Method
- Six reviewers each read one area of `build/v1` at commit 936714f, read-only, nothing run: pipeline, vendor integrations, data model and data flow, agents and engines, web app and API, and observability, tests and operations.
- The main session then re-read the code behind the most serious findings. Each finding below says **re-checked** (the main session read the code and agrees), or **reported** (a reviewer's finding, not re-read).
- Line numbers are as of 936714f. `wf` is `trigger/src/workflow.ts`; `int/` is `packages/integrations/src/`.
- Not done: no live run, no load test, no check of hosted settings (Supabase, Vercel, Trigger.dev dashboards), no check of Trigger.dev's retry behaviour against its docs.

## How the system works, end to end
1. The web app creates a campaign (`draft`) and starts the `campaign` task (`apps/web/app/api/campaigns/route.ts`).
2. `runCampaign`: `onboarding`, then Gate 1 (confirm profile). No subscription: `paused` with a payment token that lasts 30 days.
3. `shortlisting`: agents A2 to A5 score companies; rows are saved as `proposed`.
4. `await_g2`, Gate 2 (pick companies): each approved company becomes `researching` and gets its own `company-pipeline` run, three at a time per user. The campaign becomes `active`.
5. `runCompanyPipeline`: if Gate 4 is already decided it restarts at contacts (added 2026-11-20). Otherwise:
6. `researching`: tool research (collectors, then A14 to A16) or the cached research; no credible problem gives `insufficient_evidence`.
7. The brief (A8 with the critic A13), `await_g3`, Gate 3 (approve or ask for a rewrite), up to three rounds.
8. Roles and tailored CVs (A9, A10 with the fact lock), `await_g4`, Gate 4.
9. `enriching`: contacts from the people research found on LinkedIn (A11 ranks, code picks); none gives `no_contact_available`.
10. `drafting`: LinkedIn messages (A18 with A13), `await_g5`, Gate 5 (approve or skip each person), then `tracking`. The user sends by hand and marks each message sent; follow-up dates come from that.
11. Gates are Trigger.dev wait tokens with a row in `gates`; the web claims the gate, then completes the token (`trigger/src/gate.ts`, `apps/web/lib/gates.ts`).
12. Errors: `guard` in `wf` turns known failures into company `failed` or campaign `paused`; anything else is retried by Trigger.dev and, after the last try, recorded by `recordRunFailure`.

Statuses that exist in the schema but nothing ever sets: company `sending` and `done`, campaign `closed`.

## Findings: pipeline and orchestration
Reviewer's verdict: deliberate and tested in its gates, sending and cost plumbing, but correct only on the happy path. Retries replay code that is not safe to replay, and several exits leave a paying user stuck.

| ID | Severity | Finding | Evidence | Fix | Check |
|---|---|---|---|---|---|
| P1 | High | Gate 3 lets the pipeline continue without an approved brief after three rounds; only an audit row is written. Outreach then cites the last problem picked but links the earlier brief. Gate 4's answers (`roleIds`, `cvApproved`) are never read. | wf:435-448, wf:485-487 | Stop in a "needs you" status after the third round; act on the Gate 4 fields. | Re-checked (continuing without approval, Gate 4 fields unread); the brief mismatch is reported |
| P2 | High | A retry before Gate 4 can swap the brief the user approved: problems are inserted again with new ids, a new brief version supersedes the edited one, and the replayed Gate 3 decision falls back to problem 1. | wf:416-419, wf:442, wf:646-655; `trigger/trigger.config.ts:19` | Save a checkpoint per stage and skip finished stages, as the restart at contacts now does for Gate 4. | Reported; depends on Trigger.dev rerunning a task from the top, not verified |
| P3 | High | A retry of the campaign task redoes the paid shortlist with different input, because the "already seen" list includes this campaign's own rows; a decided Gate 2 resets advanced companies to `researching`. | wf:290, wf:344-347 | Exclude the current campaign, skip when rows exist, make status updates conditional. | Reported |
| P4 | High | Per-cycle caps miscount. The counter is read, changed and written back as one JSON value while three pipelines run at once; `contacts` is bumped on every contacts run, so reruns use up the cap of 30 and a later company gets "no contact available". | wf:195-201, wf:513; `packages/core/src/caps.ts:36` | Count rows, or increment in SQL. | Re-checked (the 2026-11-20 reruns each bumped it) |
| P5 | High | A stopped campaign has no way out. `resume_state` is written and never read; a campaign-level failure sets no state, so the user sees "shortlisting" forever and cannot start a new cycle. | wf:210, wf:214-218, wf:781-786; `apps/web/app/api/campaigns/route.ts:16-17` | An explicit failed state and an admin resume action. | Reported |
| P6 | Medium | Several database writes ignore the returned error, so a failed write passes silently (for example Gate 5 decisions not applied while the company moves to `tracking`). | wf:293, 419, 438, 475, 651, 751 | Check every write (`ok()`). | Reported |
| P7 | Medium | A rerun after Gate 5 overwrites approved, edited or sent messages: the save resets status and body. The admin retry uses a time-based key, so a double click can start two runs. | wf:577-580; `apps/web/app/admin/actions.ts:125` | Never write over a message that is no longer a draft. | Re-checked |
| P8 | Medium | Thin trace. Agent runs are written only when the pipeline exits, which is after Gate 5 or never; neither they nor the cost ledger carry a company id. Role search has empty catches, so "0 roles in V8" left no trace. | wf:387, wf:610; `trigger/src/stages/roles.ts:54, 74` | Record per stage, with `user_company_id`. | Re-checked (agent runs); roles reported |
| P9 | Medium | `contacts` has no unique key on (source, source_ref); saves are select-then-insert. A duplicate breaks the lookup and collision control reports zero touches. | `supabase/migrations/20261120000000_linkedin_contacts.sql:6`; `trigger/src/persist.ts` | Unique index and a real upsert. | Re-checked |
| P10 | Medium | Account deletion ignores storage errors and lists files without paging before deleting the user, so CVs can outlive the account. | `trigger/src/deletion.ts:17, 25` | Check, page, keep the request pending on failure. | Reported |
| P11 | Low | `enrich:{contact_id}:{cycle_id}` is defined and never used; the Apollo path (off) would buy credits again on a rerun. | `packages/core/src/idempotency.ts:6` | Use it or remove it with the Apollo path. | Reported |

Structure: `runCompanyPipeline` is one 240-line function with six inline closures, testable only end to end. Cut it into named stage functions with saved checkpoints (research, brief, roles, contacts, outreach) and replace the free `setCompany` calls with one `transition(from, to)`. Untested today: replay before Gate 4, Gate 3 rewrites, the budget pause, campaign failure, counter races.

## Findings: vendor integrations
Reviewer's verdict: the adapter core is production-shaped. The gaps are a generic retry around calls that are unsafe to repeat, spend guards that under-count, and Apify output that is trusted without checks.

| Adapter | Retries | Timeout | Rate limit | Fixture mode | Cost logged | Response checked |
|---|---|---|---|---|---|---|
| Claude | Yes (own layer, tier fallback) | 10 min | None in code | Yes | Real usage x price table | zod, with repair |
| Apify research | Yes, unsafe (I1) | 90 s and a run deadline | 4 per runner | Yes | Real run cost, read early | Casts |
| Apify jobs | Yes | 300 s | Daily run cap | Yes | Per-item constant | Casts |
| Free sources (SEC, Wayback, HN) | Yes | 30 s | None | Yes | $0 | Casts |
| ATS feeds, careers page | Yes | 20 s | None | Yes | $0 | zod per item |
| Apollo (off) | Yes | 30 s | None | Yes | Credits x constant | zod |
| Razorpay | 5 from web, 1 in the webhook task | 8 s | None | Record only | $0 | zod |
| Resend | Yes, with an idempotency key | 15 s | None | Yes | $0 | Cast |
| Gmail | Token yes; send once | 15 to 30 s | None | Yes | Units | Cast |
| Stripe | SDK default | Not verified | None | No | No | SDK types |

| ID | Severity | Finding | Evidence | Fix | Check |
|---|---|---|---|---|---|
| I1 | High | A paid Apify run can be started twice. Starting the run and polling it sit inside one retried block, so a 429, 5xx or timeout while polling starts a second run; the first is never logged. The same generic retry wraps Razorpay create and cancel. | `int/research/apify.ts:98-142`; `int/base/call.ts:82`; `int/razorpay/index.ts:200` | Retry only the poll; add a no-retry flag for calls that are not safe to repeat. | Re-checked (Apify); Razorpay reported |
| I2 | High | The spend caps under-count past 1,000 ledger rows. The guard fetches rows and adds them in code, and a request returns at most 1,000 rows. Cached hits also write rows. | `int/db/index.ts:76-85`; `supabase/config.toml:18` | Sum in SQL, as `ops_campaign_spend` already does. | Re-checked (hosted row limit not verified) |
| I3 | High | Apify output is trusted through casts, so a renamed field degrades silently: a search returns "0 results", a review loses its text, a failed dataset read counts as zero items, and every malformed job posting is skipped (possibly the cause of "0 roles in V8"). No test uses a recorded actor sample. | `int/research/tools.ts:162, 294-296`; `int/research/apify.ts:132`; `int/jobs/ats.ts:65` | A required-field schema per actor, a "drift" status when items return but none map, contract tests on recorded samples. | Reported |
| I4 | Medium | An invalid LLM answer is cached for 72 hours: the cache write happens before validation, so every rerun replays the bad answer and fails again. | `int/claude/index.ts:186-201, 265-268` | Validate before caching. | Reported |
| I5 | Medium | A payment event can be lost. The "processed" marker is written first and removed on failure; a killed run leaves the marker, and the retry is treated as a duplicate. Nothing reconciles subscriptions afterwards. | `int/billing/events.ts:31, 65`; `apps/web/lib/billing.ts:31, 48` | Mark done after the work, or add a daily reconcile against Razorpay. | Re-checked |
| I6 | Medium | Error classes are inconsistent: Node `fetch` puts the network error code on `cause`, which the classifier does not read, so transient network errors are treated as fatal for Razorpay, Apify, Resend and the Gmail token call; an Apify 408 for a slow actor is retried five times across two paid actors. | `int/base/errors.ts:28`; `int/jobs/apify.ts:105-109` | Classify `cause.code`; make that 408 terminal. | Reported, needs a run |
| I7 | Medium | Rate limiting is not wired: the token bucket is built only in tests; the Apify limit is per runner and a runner is made per company; SEC's 10 requests a second is not enforced. | `trigger/src/deps.ts:43, 58` | Wire one limiter per vendor into the runtime. | Reported |
| I8 | Medium | Logged cost runs low: Apify cost is read 2.5 s after a run, though the file's own comment records $0.13 read against $1.30 settled; job searches use per-item constants; Claude calls that fail after a paid response are not logged. | `int/research/apify.ts:121`; `int/jobs/apify.ts:112`; `int/claude/index.ts:326-341` | Read the settled cost later (a sweep), log paid failures. | Reported |
| I9 | Medium | Stripe is unused but reachable: its webhook route still runs and upserts subscription status if the Stripe variables are set. | `apps/web/lib/billing.ts:82-93` | Delete or gate the Stripe routes. | Reported |
| I10 | Medium | Data exposure paths: record mode writes Gmail tokens into a fixture file; Langfuse receives prompts and outputs unredacted; `result_cache` rows are never purged. No key was found in a log line or error. | `int/gmail/index.ts:117`; `int/claude/index.ts:207-208` | Redact tokens in fixtures, decide what goes to Langfuse, purge the cache on a schedule. | Reported |
| I11 | Low | One vendor call bypasses the adapters (the diagnostic's Apify check, no timeout), and the Supabase client has no fetch timeout. | `trigger/src/tasks/diagnostics.ts:49`; `int/db/index.ts:16` | Route through the adapter; set a timeout. | Reported |
| I12 | Low | Model table: ids and prices match the reference for Haiku 4.5, Sonnet 5.5 and Opus 5.5. Haiku 4.5's "not retired before 2026-10-15" date has passed, and Haiku 5.5 is listed at a tenth of the price. | `packages/core/src/models.ts` | Move the small tier to Haiku 5.5 after an eval run (Q15). | Reported |

Sound as built: the LLM cache key (vendor, agent and prompt version, and a hash of model, limits, prompts, tools and schema), and the Razorpay webhook check (HMAC over the raw body, constant-time compare, state re-fetched from Razorpay so replay and ordering are safe).

## Findings: web app, API and billing flow
Reviewer's verdict: structure, ownership checks, tests and decision references are deliberate and consistent. The gaps are failure paths, atomicity, cost limits and honest states. No cross-user data leak was found.

Every API route and server action was listed with its caller, ownership check and body validation. All routes that take an id from the client check ownership through `campaigns.user_id` and return 404 when it is not the caller's. The exceptions and weak spots are the findings below.

| ID | Severity | Finding | Evidence | Fix | Check |
|---|---|---|---|---|---|
| W1 | High | Checkout can start a second paid subscription. The old one is reused only while Razorpay still shows it as `created`. After the user pays but before the webhook lands (or if it fails), the page still offers "Subscribe", and a click creates a new subscription while the first keeps charging, untracked. | `apps/web/lib/billing.ts:115-127`; `int/razorpay/index.ts:110`; `apps/web/app/onboarding/page.tsx:39` | When the existing subscription is authenticated or active at Razorpay, sync it and show "confirming payment"; never create another. | Re-checked (path); timing needs a run |
| W2 | High | Starting a cycle is neither atomic nor recoverable. The route checks, inserts, then starts the run with no error handling, and there is no unique index on open campaigns. A failed start leaves a `draft` row: the dashboard shows "Running" forever and every retry gets "already active". Two parallel requests start two runs. | `apps/web/app/api/campaigns/route.ts:16-23`; `supabase/migrations/20261004000000_core_schema.sql:85-101` | Partial unique index on open campaigns; catch, clean up and offer a retry. | Re-checked |
| W3 | High | CV upload and parse have no cap: every upload is a new paid LLM run, limited only by having a subscription, and production has no spend cap outside a campaign. A parse during a cycle overwrites the CV the fact lock depends on. A failed start leaves the status at `parsing` with the upload control hidden. | `apps/web/app/api/cv/parse/route.ts:9-17`; `apps/web/app/api/cv/upload-url/route.ts:15-18`; `int/budget.ts:20-24`; `trigger/src/cv.ts:26` | The same campaign guard as CV edits, a daily cap, catch and set `failed`. | Re-checked (route); budget and overwrite reported |
| W4 | Medium | There is no path to a second cycle. Only account deletion ever closes a campaign, so month two of a subscription gets nothing new. | `apps/web/lib/account.ts:60`; `apps/web/app/api/campaigns/route.ts:16-17` | Define how a cycle ends and the next begins (a product decision). | Reported |
| W5 | Medium | The "recent sign-in" check for export and account deletion uses the token's issue time, which renews on every refresh, so an old session passes. | `apps/web/lib/account.ts:7-8`; `apps/web/app/api/export/route.ts:11` | Use the sign-in time. | Reported, likely |
| W6 | Medium | Database errors are read as "no data": 71 reads keep only `data`. A read error on the dashboard sends a user with a live search to onboarding; several writes report success unchecked. | `apps/web/lib/data.ts:8-16`; `apps/web/lib/outreach.ts:59, 97`; `apps/web/lib/edits.ts:26-28` | One `must()` helper, like the workflow's `ok()`. | Reported |
| W7 | Medium | Deliberate stops are mislabelled. A plan refusal or a "needs review" stop shows as "Failed: our team is on it"; a cost-cap pause leaves companies on "Running"; the company page promises an email for failed and insufficient-evidence companies; "queued" and "retrying" are never shown. | `trigger/src/workflow.ts:208-223`; `apps/web/components/ui.tsx:30`; `apps/web/app/app/company/[id]/page.tsx:51` | A "stopped" status with a reason; show retrying and queued. | Reported (matches V8 finding 7) |
| W8 | Medium | Admin cost and metrics pages load whole tables and add them up in code, so they are silently cut at 1,000 rows. "Live cost" is the number used to approve paid runs. | `apps/web/lib/admin.ts:63`; `apps/web/lib/metrics.ts:31-40` | SQL aggregates. | Reported |
| W9 | Medium | One click has global, permanent effects: "It bounced" and a reply of "no" write the shared do-not-contact list and mark the shared contact unavailable, with no confirm and no undo. | `apps/web/lib/outreach.ts:67, 126-127` | Confirm, undo, and keep it per-user until verified. | Reported |
| W10 | Medium | No rate limit anywhere in the web app. Besides W3: brief edits are accepted after approval and each starts a PDF render. | `apps/web/lib/edits.ts:54-56` | Per-user limits on the routes that start paid or heavy work. | Reported |
| W11 | Low | The approve button at Gate 4 shows with zero roles or held CVs, and its inputs do nothing (see P1). | `apps/web/app/app/company/[id]/roles/page.tsx:32, 68` | With P1. | Reported |
| W12 | Low | Brief edits patch the markdown with a first-match string replace, where `$&`-style text expands; the public brief page shows that markdown. | `apps/web/lib/edits.ts:82` | Rebuild from the slots (`fill()` already does). | Reported, likely |
| W13 | Low | Internals reach users: a raw error message on gate resume, raw status words as copy, "Check: numbers differ" styled green. | `apps/web/lib/gates.ts:58`; `apps/web/app/app/company/[id]/outreach/page.tsx:43` | Plain messages; map statuses to labels. | Reported |
| W14 | Low | Copy against BRIEF: a public "DRAFT: needs founder copy" banner is on home, pricing, terms and privacy; home says "one-page" and "Start" goes to sign-in, where BRIEF says an 800 to 1,000 word brief and "Start for $99/month" to checkout. No em dashes or hype words were found. | `apps/web/app/page.tsx` | With the landing page (C4). | Reported |
| W15 | Low | Hygiene: legacy Stripe routes are live; `APP_ENV` defaults to `local`, which is the switch for the test-subscription route; the Gate 5 status list is duplicated; no security headers. | `apps/web/app/api/billing/portal/route.ts:17`; `packages/core/src/env.ts:51`; `apps/web/lib/data.ts:5`, `apps/web/lib/account.ts:11` | Remove Stripe routes; make `APP_ENV` required when deployed; one shared list; add headers. | Reported |

Checked and sound: cross-user access (gate, message, assignment, company and role ids are owner-checked); contact details (emails and LinkedIn links are withheld before Gate 5 in the page data and the export); the public brief link (192 random bits, noindex, no-referrer; gap: no revoke or expiry); the webhook signature check; the auth redirect guard; users cannot promote themselves to admin. STATE.json's unknown about the signup profile row is answered: a database trigger creates it (`core_schema.sql:498-512`).

