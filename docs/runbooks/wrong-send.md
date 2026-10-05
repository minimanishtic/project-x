# Wrong or embarrassing send

**First: stop all sending.** /admin > Sending > "Pause all sending". This blocks the Gmail dispatcher and
copy-to-send at once. It is audited (`sends.paused`).

**Then investigate**
1. Which message: `select id, status, send_via, sent_at, subject, gmail_message_id from outreach_messages where ...;`
2. How it got approved: Gate 5 decision in `gates.decision_json`, edits in `draft_edits`, admin edits in `audit_log`.
3. Scope: same template, engine version or agent prompt on other approved emails?
   `select count(*) from outreach_messages where status = 'approved';`

**Then act**
- Tell the user what happened and what we are doing. Plain language, no blame.
- If the recipient is upset: the user replies from their own mailbox (we cannot read or send in their thread on their
  behalf beyond approved emails). Add the address to `suppression_list`.
- If a template or prompt caused it: fix behind evals, or roll back ([engine-rollback.md](engine-rollback.md)).
- Cancel similar approved emails if needed: `update outreach_messages set status = 'cancelled' where ...;` (Manish).

**Resume:** /admin > "Resume sending" only after the cause is fixed. Note the incident in PROGRESS.md.
