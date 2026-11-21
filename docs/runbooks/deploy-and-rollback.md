# Deploy and roll back (staging today; the same steps for production later)

Written 2026-11-21 for audit finding O9: deploys were made by hand from one laptop and there were no rollback steps.
The vendor facts below were read from the vendors' own pages on 2026-11-21; each has its link.
Deploying to production, and running migrations against production, is Manish's action (CLAUDE.md).

## The three parts and their order
A release has up to three parts. Deploy them in this order; roll back in the reverse order.

| Order | Part | Where | Why this order |
|---|---|---|---|
| 1 | Database migrations | Supabase project | The new worker and site call functions and use columns that must exist first. Every migration so far only adds things, so the old worker and site keep working after it. |
| 2 | Worker | Trigger.dev, environment `prod` (this is the staging stack's worker until production exists) | The site starts runs on the worker. |
| 3 | Site | Vercel | Last, so no page calls something the worker or database does not have yet. |

## Before any deploy
1. Everything is committed: `git status` shows nothing to commit.
2. `scripts/deploy-staging.sh check` passes (it runs `pnpm verify` and `pnpm build`), and the commit is pushed and
   green in CI. CI also runs the browser test (`pnpm e2e`, about 7 minutes), which `pnpm verify` does not: when a
   change renames a button or a queue label, run `pnpm e2e` before pushing.
3. Read the new files in `supabase/migrations` since the last deploy. For a migration that adds a unique index or a
   stricter rule, check the live data first (see "Checks before specific migrations").
4. Note what is live now, so you can go back: the Vercel deployment id (Vercel dashboard, or `npx vercel ls`) and
   the Trigger.dev version (for example `20261120.4`, on the project's Deployments page).

## 1. Database migrations
- List what the project has: Supabase dashboard, or the Supabase connector's "list migrations". Compare with
  `supabase/migrations`.
- Apply each missing file, oldest first, with the connector's "apply migration" (or the SQL editor), then make sure
  the recorded version in `supabase_migrations.schema_migrations` is the file's timestamp, so the next comparison is right.
- Apply one migration at a time and wait for each answer. The connector records a migration under the second it
  ran, so two sent in the same second collide ("duplicate key ... schema_migrations_pkey") and the second one is
  rolled back whole; send it again (seen 2026-11-21).
- `pnpm staging:check` reports how many migrations the project has recorded.

### Checks before specific migrations
- `20261121000200_one_open_campaign.sql` (one open cycle per user). It fails if any user has two open cycles. Check first:
  `select user_id, count(*) from campaigns where state <> 'closed' group by user_id having count(*) > 1;`
  Close the extra ones (oldest first) before applying.

### Rolling a migration back
There are no "down" migrations. All migrations so far are additive, so the normal rollback leaves the database as it
is and rolls back only the worker and the site. If a migration itself must be undone, the SQL is:

| Migration | Undo (only after the worker and site that need it are rolled back) |
|---|---|
| `20261121000000_ledger_spend_fns` | `drop function public.ledger_spend(uuid, text, timestamptz, boolean); drop function public.campaign_cost_by_vendor(uuid); drop function public.user_spend_since(timestamptz);` |
| `20261121000100_campaign_counter_fns` | `drop function public.bump_campaign_counter(uuid, text, numeric); drop function public.set_campaign_counter(uuid, text, numeric);` |
| `20261121000200_one_open_campaign` | `drop index public.campaigns_one_open_per_user;` |
| `20261121000300_company_stopped` | Only when no row has status `stopped`: restore the status check without `'stopped'` and `alter table public.user_companies drop column stop_reason;` |
| `20261121000400_campaign_failed` | Only when no campaign has state `failed`: restore the state check without `'failed'`. |
| `20261121000500_deletion_keeps_touches` | Only when no touch has a null user: `alter column user_id set not null` and restore the foreign key with `on delete cascade`. |

## 2. Worker (Trigger.dev)
- Deploy: `scripts/deploy-staging.sh worker`. The command prints the new version (the form seen so far is
  `YYYYMMDD.N`). `--skip-sync-env-vars` is on purpose: the worker's variables are set in the Trigger.dev dashboard.
- What "current version" means: "the current version defines which version of the code new task runs will execute
  against", and a run that has started is locked to the version it started on, retries included
  (https://trigger.dev/docs/deployment/overview). Runs waiting at a gate started on the old version and finish on it.
- Roll back: promote the earlier version, in the dashboard or with
  `pnpm --filter @app/trigger exec trigger promote <version> --env prod`
  (https://trigger.dev/docs/cli-promote-commands). New runs then use that version.
- Deploy without switching: add `--skip-promotion` to the deploy command; promote it later the same way
  (https://trigger.dev/docs/cli-deploy-commands).
- Not stated in the docs: which version a run uses if it was queued but had not started when the version changed.
- After deploying, run the free `research-diagnostic` task from the Trigger.dev test page before any paid run.

## 3. Site (Vercel)
- Deploy: `scripts/deploy-staging.sh site`. It deploys an archive of the commit, so no local file can leak into it.
- Check: the site's `/login` page answers 200, and the deployment shows as Ready.
- Roll back: Instant Rollback. Dashboard: the project's Production Deployment tile, "Instant Rollback", pick the
  earlier deployment. Command line: `npx vercel rollback <deployment id or url>`. It "points production traffic to
  the deployment you specify without rebuilding" (https://vercel.com/docs/instant-rollback,
  https://vercel.com/docs/cli/rollback).
- After a rollback Vercel "turns off auto-assignment of production domains": the next deploy does not go live by
  itself. Make it live with `npx vercel promote <deployment id or url>`, which turns auto-assignment back on
  (https://vercel.com/docs/cli/promote).
- On the Hobby plan only the deployment just before the current one can be rolled back to.
- Environment variables are not rolled back with the code.

## If a deploy goes wrong
1. Site misbehaves: roll the site back first (seconds, no rebuild). Users see the old pages again.
2. Runs fail on the worker: promote the earlier worker version. Runs already started stay on the version they
   started on; an admin can retry a failed or stopped company, and resume a failed or paused cycle, from the admin pages.
3. Leave the database as it is unless a migration itself is the problem.
4. Write what happened in docs/JOURNAL.md, and add a test for the cause before the next deploy.

## CI
`.github/workflows/verify.yml` runs verify, build and the browser test on every push to `main` and `build/v1`.
Since 2026-11-21 (D226) the branch is pushed and staging runs a commit that is green in CI (58197eb). Deploy only
commits that are green in CI: `gh run list --branch build/v1 --limit 1`.
