#!/usr/bin/env bash
# Deploys the committed code (HEAD) to the staging stack. Audit O9 (2026-11-20): deploys were typed by hand from one
# laptop and the commands lived in a handoff note. Steps and rollback: docs/runbooks/deploy-and-rollback.md.
#
#   scripts/deploy-staging.sh check    verify and build what is committed; nothing is deployed
#   scripts/deploy-staging.sh worker   deploy the Trigger.dev worker (after the database migrations)
#   scripts/deploy-staging.sh site     deploy the site to Vercel (after the worker)
#
# Database migrations are not applied by this script (see the runbook). No secret is read or printed here: the
# Vercel and Trigger.dev command line tools use the logins already on this machine.
set -euo pipefail
cd "$(dirname "$0")/.."

# Project identifiers, not secrets (also in docs/handoffs/2026-10-30-v8-pricing.md). Override for another project.
: "${VERCEL_ORG_ID:=team_aLmhOPsV5yb7NBmyXN7sj2O1}"
: "${VERCEL_PROJECT_ID:=prj_ugvwpb8hOaAxRDRaDgJdutUGoxFy}"

clean_tree() {
  # Deploys are made from a commit, never from uncommitted edits. Untracked files are not part of a commit.
  if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    echo "There are uncommitted changes. Commit or stash them first: a deploy must match a commit." >&2
    exit 1
  fi
}

case "${1:-}" in
  check)
    clean_tree
    caffeinate -i pnpm verify
    caffeinate -i pnpm build
    echo "OK: $(git rev-parse --short HEAD) passes verify and builds."
    ;;
  worker)
    clean_tree
    echo "Deploying the worker from $(git rev-parse --short HEAD). The database must already have every migration in supabase/migrations."
    caffeinate -i pnpm --filter @app/trigger exec trigger deploy --env prod --skip-sync-env-vars
    ;;
  site)
    clean_tree
    tmp="$(mktemp -d)"
    trap 'rm -rf "$tmp"' EXIT
    # git archive ships exactly the commit: no .env file and no untracked file can reach Vercel.
    git archive HEAD | tar -x -C "$tmp"
    echo "Deploying the site from $(git rev-parse --short HEAD)."
    (cd "$tmp" && VERCEL_ORG_ID="$VERCEL_ORG_ID" VERCEL_PROJECT_ID="$VERCEL_PROJECT_ID" caffeinate -i npx --yes vercel@latest deploy --prod --yes)
    ;;
  *)
    sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'
    exit 2
    ;;
esac
