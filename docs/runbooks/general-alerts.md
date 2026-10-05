# Other alerts

**`cost_over_budget`**: a campaign spent over 100% of its cycle budget (default $30). The workflow pauses it at
100% (`paused_reason = 'cost_cap'`); this alert repeats every 6 hours while it stays over. Check `usage_ledger` for
the campaign by step and vendor. A loop or a retry storm is a bug: fix it. A legitimately expensive user: decide with
Manish whether to raise `campaigns.budget_usd` and resume.

**`gate_resume_latency`**: a gate was decided more than 10 minutes ago and the workflow has not picked it up
(`gates.resumed_at` is null). Check the Trigger.dev run for that campaign (tag `user:<id>`): is it waiting on the
token? If the token was never completed, re-submit the decision from /admin (gate page). If the run died, its
failure is recorded; restart the pipeline from /admin.

**`failed_step_rate`**: more than 2% of steps failed in the last hour. Look at `audit_log` rows with
`stage.failed` and `stage.needs_human` for the hour; group by error. Usually one vendor: go to that vendor's runbook.

**`run_failed`**: a campaign or company pipeline failed after all retries. The company shows as failed to the user.
Read the error in the alert, fix the cause, then re-run from /admin.

**`critic_fail_rate`**: the critic rejected more than 15% of an agent's first drafts today. Read rejected drafts in
/admin/qa. Often a prompt or engine change: see [engine-rollback.md](engine-rollback.md).
