# Export and deletion

**Self-serve:** Settings > Your data. Both need a sign-in within the last 15 minutes.
- Export: JSON of the user's profile, campaigns, companies, drafts, sends and replies. Contact emails appear only
  for companies past Gate 5.
- Deletion: work stops at once (cycle closed, unsent emails cancelled). The `account-deletion` job (daily 03:30 UTC)
  then cancels Stripe, deletes storage folders and the auth user (all owned rows cascade). The audit row is kept.
  SPEC 7: done within 7 days.

**When a user emails instead**
1. Confirm the request came from the account's email address.
2. Ask them to use Settings (it records consent and the re-auth). If they cannot, Manish can trigger the same steps.

**Check a deletion finished:** `select deletion_requested_at from profiles where email = '...';` (row gone means done);
`select action, created_at from audit_log where action in ('account.deletion_requested', 'account.deleted') and entity_id = '<user id>';`

**If it is stuck:** a paying user is not deleted while the Stripe subscription cannot be cancelled. Check the job
log, fix Stripe, and the next daily run completes it.
