# Runbooks

One page per incident type from SPEC 17. Each says how you find out, what to check, what to do, and how to close it.
Alerts arrive in Slack through n8n (`N8N_ALERT_WEBHOOK_URL`); the monitor (`ops-monitor`, every 15 min) and the
workflow send them. Thresholds are in `trigger/src/monitor.ts`.

Deploying and rolling back (database, worker, site): [deploy-and-rollback.md](deploy-and-rollback.md).

| Alert kind | Runbook |
|---|---|
| `gmail_revoked_daily`, user email "reconnect Gmail" | [gmail-token-revoked.md](gmail-token-revoked.md) |
| Google warns about the OAuth app, consent screen errors | [google-verification.md](google-verification.md) |
| Apollo 402/403/429, `needs_human` from stakeholders | [apollo-credits.md](apollo-credits.md) |
| `queue_depth`, `failed_step_rate` with Claude 429/529 | [claude-overload.md](claude-overload.md) |
| Shortlist or roles empty, careers page errors | [apify-output-changed.md](apify-output-changed.md) |
| `critic_fail_rate`, a bad engine release | [engine-rollback.md](engine-rollback.md) |
| `billing_reconcile` (daily check found a subscription that differed from Razorpay, or could not read one) | No page yet. The alert lists each subscription with its old and new status; the row is already corrected and an audit row `subscription.reconciled` is written. Check the Razorpay dashboard for that subscription and the webhook delivery log for the event that did not arrive |
| A user asks for their data or deletion | [export-and-deletion.md](export-and-deletion.md) |
| An email went to the wrong person or said the wrong thing | [wrong-send.md](wrong-send.md) |
| `cost_over_budget`, `gate_resume_latency`, `run_failed` | [general-alerts.md](general-alerts.md) |

Production changes (deploys, migrations, data fixes) are Manish's action. These pages say when to ask him.
