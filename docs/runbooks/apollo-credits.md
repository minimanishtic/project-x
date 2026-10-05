# Apollo credits or rate limits

**How you find out:** stakeholder stage failures (`needs_human` alerts for the stakeholder step), Apollo 402/403
errors in Sentry, 429s with retries in logs. The monitor does not read Apollo's credit balance yet (needs the key
and a documented endpoint: not verified).

**What already happens:** 429 and 5xx are retried with backoff (adapter). No credits or no API access is terminal:
the company goes to `failed` and admin is alerted. People search is free; only `people/bulk_match` (enrich) uses
credits, and only for contacts that passed collision control.

**Check**
1. Apollo dashboard: credits left this period.
2. `select date_trunc('day', created_at) d, sum(units) from usage_ledger where vendor = 'apollo' group by 1 order by 1 desc limit 14;`
3. Compare with the per-cycle cap (45 contacts per user per cycle, SPEC 16).

**Fix**
- Out of credits: buy credits or upgrade (Manish). Then re-run failed companies from /admin (company page).
- Rate limited: lower the `apollo` limit in `trigger/src/limits.ts` (one change at a time, note it in PROGRESS.md).

**Close:** credits available, failed companies re-run or replaced.
