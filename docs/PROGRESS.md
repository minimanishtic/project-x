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
- [ ] 0.7 Integration adapter base (retries, classification, rate limiter, fixture mode, cost logging)
- [x] 0.8 Claude adapter (structured output, Langfuse trace, cost from config/models.ts)
- [ ] 0.9 Sentry in web and workers (with redaction)
- [ ] 0.10 Trigger.dev config, queues, gate() helper, test workflow, gate decision route
- [ ] 0.11 Stripe test mode: checkout, portal, webhook, subscription sync, access gate
- [ ] 0.12 Marketing and legal shell pages
- [ ] 0.13 /admin shell behind admin role
- [x] 0.14 Ops alert helper (n8n webhook)
