# Claude sustained overload

**How you find out:** `queue_depth` (claude-realtime backlog over 500 for 15 minutes), `failed_step_rate`, Claude
429/529 errors in Sentry, users waiting long for shortlists.

**What already happens:** the adapter retries 429/529/5xx with backoff (max 5 attempts). Runs that still fail after
Trigger.dev retries are recorded (`stage.failed`), the company shows as failed, and `run_failed` alerts.

**Check**
1. Anthropic status page and the Console usage page (rate limits per tier).
2. Trigger.dev dashboard: queued runs for `campaign` and `company-pipeline`.
3. Langfuse: latency per model tier; is one agent much slower than usual?

**Fix (one change at a time)**
- Provider incident: wait. Runs queue durably; nothing is lost. Tell affected users their search is delayed.
- Our rate limit: lower `claudeRealtime.total` in `trigger/src/limits.ts` so we queue instead of erroring, or ask
  Anthropic for a higher tier (Manish).
- One runaway user: check `usage_ledger` by user; the cycle budget pauses campaigns at 100%.

**Close:** queue under 500, failed steps re-run from /admin.
