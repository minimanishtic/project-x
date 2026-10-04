#!/usr/bin/env bash
# Commit only when `pnpm verify` passes (CLAUDE.md: verify must pass before every commit).
# Usage: scripts/vcommit.sh "type(scope): message"
set -euo pipefail
export PATH="$HOME/.nvm/versions/node/v24.21.0/bin:$PATH"
log=$(mktemp)
if ! pnpm verify >"$log" 2>&1; then
  grep -E "error|✖|FAIL|×" "$log" | head -20
  echo "verify failed; nothing committed"
  exit 1
fi
grep -E "Tests " "$log"
git add -A
git commit -q -m "$1

Co-Authored-By: Claude Opus 5.5 (1M context) <noreply@anthropic.com>"
git log --oneline -1
