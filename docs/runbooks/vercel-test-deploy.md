# Test-key deploy to the Vercel production domain (BUILD_PLAN S.3 launch path, D130)

Goal: a deployed webhook URL for Razorpay **test mode**, before the brand and custom domain exist. The deploy uses
test keys only and runs on the project's `<project>.vercel.app` production domain. Deploying is Manish's action.

## 1. Vercel project
- Root directory `apps/web` (Next.js). Same Git repository, branch `build/v1` or whatever branch you deploy.
- **Deployment Protection: Standard Protection** (Settings > Deployment Protection). Under Standard Protection the
  production domain is public; generated deployment URLs and previews are protected. "All Deployments" would put the
  webhook behind Vercel's login. Docs (2026-09-15): https://vercel.com/docs/deployment-protection
- Webhook URL to use: `https://<project>.vercel.app/api/webhooks/razorpay`, the production **domain**, not a
  generated deployment URL (`<project>-<hash>-<team>.vercel.app`, protected) and not a preview URL.

## 2. Environment variables (Vercel, Production environment; test keys only)
- `APP_ENV=preview` for this test-key deploy (D137); `staging` before the first deployed PMM run, `production` at
  launch. Preview and staging keep the same outside-production rails (Razorpay refuses live keys, email only to
  `EMAIL_ALLOWLIST`).
- Every deployed env (preview, staging, production) refuses to boot unless (packages/core/src/env.ts, C1):
  - `FIXTURE_MODE=off`;
  - `NEXT_PUBLIC_APP_URL=https://<project>.vercel.app` and `NEXT_PUBLIC_SUPABASE_URL` (the staging project's URL) are
    both set and neither points at localhost.
- Keys the billing test needs in preview (not enforced at boot in preview): `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
  `SUPABASE_SECRET_KEY`, `TRIGGER_SECRET_KEY`, `TRIGGER_PROJECT_REF`, `RAZORPAY_KEY_ID` (rzp_test_...),
  `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_PLAN_ID`.
- Staging and production also require every key in DEPLOYED_REQUIRED: the eight above plus `ANTHROPIC_API_KEY`,
  `APIFY_TOKEN`, `APOLLO_API_KEY`, `RESEND_API_KEY`, `NOTIFY_FROM_EMAIL`, `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`,
  `LANGFUSE_BASE_URL`, `SENTRY_DSN`.
- `RAZORPAY_WEBHOOK_SECRET`: a new value for the deployed test-mode webhook (do not reuse the tunnel one).
- Never set `RAZORPAY_CAPTURE_WEBHOOKS` (local only).

## 3. Database and background tasks (Manish)
- A Supabase **staging** project with all migrations in `supabase/migrations/` applied (never production).
- Trigger.dev: deploy the tasks in `trigger/` (including `razorpay-event`, D129) to the Trigger.dev environment whose
  `TRIGGER_SECRET_KEY` the Vercel app uses, with the same `RAZORPAY_*` and Supabase variables set in Trigger.dev.
  The worker runs the same boot check, so it also needs `APP_ENV`, `FIXTURE_MODE=off`, `NEXT_PUBLIC_APP_URL` and
  `NEXT_PUBLIC_SUPABASE_URL` with the same values as Vercel.
  CLI docs: https://trigger.dev/docs/cli-deploy-commands (not verified for exact flags; check before running).

## 4. Checks after the deploy (Claude Code, with Manish's go)
1. One unauthenticated request:
   `curl -s -o /dev/null -w "%{http_code}" -X POST https://<project>.vercel.app/api/webhooks/razorpay -d '{}'`
   Expect **400** (`{"error":"Invalid signature."}`). A 401 or a Vercel login page means the route is behind
   Deployment Protection: switch the project to Standard Protection.
2. Reply time, 20 signed requests, which include starting the Trigger.dev run:
   `RAZORPAY_WEBHOOK_SECRET=<deployed secret> pnpm webhook:timing --url https://<project>.vercel.app --label warm`
   Then after at least 15 minutes idle: the same with `--label cold`.
   Pass: all 20 start a run, max < 5000 ms, p95 < 2000 ms.
3. Then point the Razorpay test-mode webhook at the URL above (same subscription events, the deployed secret) and
   re-enable it if Razorpay disabled it.
