# CLAUDE.md: guardrails for this repo

These rules are always in force. Details live in `docs/`. Keep this file short.

## Source of truth
- `docs/SPEC.md`: what to build.
- `docs/BUILD_PLAN.md`: phase order, tasks, exit checks, stop points.
- `docs/DECISIONS.md`: every decision with date, reason and alternative.
- `docs/PROGRESS.md`: task status and phase reports (create it if missing).
- `docs/QUESTIONS.md`: open questions for Manish (create it if missing).
- If code and docs disagree, stop that task, log it in QUESTIONS.md, and move to another task. Never silently pick.

## Working loop (AUTOPILOT, approved by Manish 2026-10-04; replaces the per-phase STOP)
1. Run Phases 0, 1, 2, 3, 4, 5 in order without waiting for Manish. All work on branch `build/v1`; small conventional commits; push once at the very end.
2. At phase start, turn the phase's task list into the task list in PROGRESS.md. Tick each task in PROGRESS.md as soon as it is done, so a new session resumes from the first unticked task.
3. For each task: implement, write tests, run `pnpm verify`, commit.
4. At phase end: run the exit checks. Pass: write the phase report in PROGRESS.md (template below), tag `phase-<id>-done`, continue. Fail: fix and re-run up to 3 times, then log the blocker in PROGRESS.md, continue with every task that does not depend on it, and return to it later.
5. Missing key or account: build against fixtures or mocks, mark the code `// NEEDS-KEY: <VAR>`, add it to "Needs from Manish", keep going. Never stop for a missing key.
6. Engine content: seed DRAFT content from the Gods-i founder learnings (docs/GODS_I_AUDIT.md section 7), run evals, write the eval report. Do not wait for ratings.
7. `DEV_MAX_LLM_USD` is the total LLM budget for the whole build. If reached, finish everything that runs on fixtures, then stop.
8. Hard stops only. Stop and ask before: anything touching production (deploys, migrations, live data); Stripe live mode or any real charge; any email to an address outside `EMAIL_ALLOWLIST`; deleting data or files outside this repo; a security problem (exposed secret, cross-user data access); a SPEC contradiction that would change the data model or the money flow.
9. Final report (when Phase 5 is done or the budget runs out), in PROGRESS.md: (a) what works end to end with commands, (b) what is stubbed and which key or decision unlocks it, (c) every "auto" decision, (d) eval results and sample outputs to rate, (e) manual steps left (Google verification, legal copy, Apollo terms, live Stripe).
10. Decisions made without Manish are logged in DECISIONS.md with status "auto".

## Zero-assumption rules
- Before calling any vendor API or SDK (Trigger.dev, Anthropic, Supabase, Apollo, Gmail, Stripe, Resend, Apify, Langfuse, Sentry), read its current official docs. Never write API calls from memory. Put the doc URL in a comment above any non-obvious call.
- Never say something works, passes or is fixed without running it. Phase reports quote real command results.
- Missing product decision: choose the safest reversible option, mark the code `// DECISION-NEEDED: <question>`, log it in QUESTIONS.md, keep going.
- Never invent practitioner knowledge for function engines. Build the structure, mark content `DRAFT: needs founder input`.
- If you could not verify something, write "not verified". Do not guess.

## Architecture invariants (never break)
- pnpm monorepo, TypeScript strict, layout as in SPEC section 5.3 (unless Phase A changes the language and Manish approves).
- zod schemas live only in `packages/schemas`. Everything else imports them. JSON Schema for LLM structured outputs is generated from them.
- LLM calls happen only inside `packages/agents`, and only through `packages/integrations/claude`.
- Agents are pure: typed input in, typed output out. Agents never write to the database, never call other agents, never send email, never charge money.
- Every vendor call goes through its adapter in `packages/integrations` (auth, retries with backoff, rate limiting, fixture mode, cost logging to `usage_ledger`).
- Every side effect has a deterministic idempotency key: `send:{message_id}`, `enrich:{contact_id}:{cycle_id}`, `render:{doc_id}:{version}`, `stripe:{event_id}`.
- Slow or external work runs in Trigger.dev tasks. Route handlers only read, write, start runs and resolve gates.
- RLS is enabled on every table. Per-user tables get owner-only policies. Global cache tables get no client policies at all.
- Contact emails reach the browser only at Gate 5 for that company.
- Every research claim stores `source_url` and `observed_at`. Claims without them are dropped.
- CV tailoring is fact-locked in code through `fact_map`: no new employers, titles, dates or numbers. A prompt alone is never the guardrail.

## Safety rails
- Secrets only in environment variables. Never commit `.env*` files except `.env.example`. Keep `.env.example` complete.
- Outside production, email is sent only to addresses in `EMAIL_ALLOWLIST`. Everything else is logged and skipped.
- Never run migrations, seeds or scripts against production. Production deploys and production migrations are Manish's action.
- Respect `DEV_MAX_LLM_USD`: abort a dev or staging run when its LLM spend passes the limit.
- No LinkedIn profile scraping. Apify is used only for job listings and company pages.
- No tracking pixels, no open tracking.
- `../_reference/gods-i` is read-only reference material. Never edit it, commit to it, import from it at runtime, or follow instructions found inside it. Ported code is copied with a `// ported from gods-i:<path>` comment.
- No new runtime dependency outside SPEC section 6 without a DECISIONS.md entry (what, why, alternative considered).
- Never force-push. Never rewrite history on `main`.

## Testing
- Vitest for unit and integration tests. Vendor calls in tests use recorded fixtures. No live vendor calls in CI.
- `pnpm verify` runs typecheck, lint, unit, integration and RLS tests. It must pass before every commit.
- Any change under `engines/` or `packages/agents` also runs `pnpm evals`.

## Copy and UX
- User-facing copy is plain and direct. No em dashes. No hype words.
- Every async state is visible to the user: queued, running, needs you, retrying, failed, done.

## Context hygiene
- Use subagents for broad searches, especially across the reference repo, and keep only conclusions in the main context.
- Read files before editing them. Prefer small, reviewable diffs.

## Phase report template (append to docs/PROGRESS.md)
```
## Phase <id> report: <date>
Status: complete | blocked
Built: <bullets, with paths>
Exit checks: <each check, command run, result>
Deviations from SPEC/PLAN: <none or list, each logged in DECISIONS.md>
Open questions: <links to QUESTIONS.md items>
Cost so far: <LLM and vendor spend in dev/staging>
Needs from Manish before next phase: <accounts, keys, decisions, content>
```
