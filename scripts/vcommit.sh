#!/usr/bin/env bash
# Commit only when `pnpm verify` passes (CLAUDE.md: verify must pass before every commit).
# Stages tracked changes (git add -u) plus any files named after the message; never git add -A (D115).
# Stops and lists untracked files that were not named, instead of committing.
# Usage: scripts/vcommit.sh "type(scope): message" [new-file ...]
set -euo pipefail
export PATH="$HOME/.nvm/versions/node/v24.21.0/bin:$PATH"
msg="$1"; shift
untracked=$(git ls-files --others --exclude-standard)
for f in "$@"; do
  untracked=$(printf '%s\n' "$untracked" | grep -vxF -- "$f" || true)
done
if [ -n "$untracked" ]; then
  echo "untracked files not named on the command line; nothing committed:"
  printf '%s\n' "$untracked" | sed 's/^/  /'
  echo "name them after the message to include them, or ignore or remove them"
  exit 1
fi
log=$(mktemp)
if ! pnpm verify >"$log" 2>&1; then
  grep -E "error|✖|FAIL|×" "$log" | head -20
  echo "verify failed; nothing committed"
  exit 1
fi
grep -E "Tests " "$log"
git add -u
if [ "$#" -gt 0 ]; then git add -- "$@"; fi
git commit -q -m "$msg

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
git log --oneline -1
