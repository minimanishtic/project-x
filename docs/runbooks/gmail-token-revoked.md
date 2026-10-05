# Gmail token revoked (401 / invalid_grant)

**How you find out:** the user gets "reconnect Gmail to keep sending" by email right away; you get the daily
`gmail_revoked_daily` summary at 13:00 UTC; `mailboxes.status = 'revoked'` with `last_error`.

**What already happened automatically**
- The dispatcher stopped sending from that mailbox. The email it was about to send went back to `approved`
  (nothing was sent: the token failed before or at the send).
- One reconnect email per mailbox (`reconnect_notified_at`).
- Copy-to-send still works for the user.

**Testing mode (before Google verification, Q18):** while the OAuth app is in "Testing" publishing status, Google
expires refresh tokens after 7 days (https://developers.google.com/identity/protocols/oauth2, "Refresh token
expiration"). Every live test mailbox therefore needs a reconnect once a week. With `GOOGLE_OAUTH_APP_TESTING=true`
(the default) the reconnect email tells the user this and asks for a weekly reconnect. Set it to `false` once Google
verifies the app.

**Check**
1. `select email, status, last_error, revoked_at from mailboxes where status = 'revoked';`
2. Common causes (Google OAuth docs): the user removed access in their Google account, changed their password,
   the token was unused for 6 months, or the app is in "Testing" status (tokens expire after 7 days, see above).
   A wave of revocations exactly 7 days after connecting means Testing-mode expiry, not a problem.
3. Many at once: suspect the OAuth client (secret rotated, client deleted, verification revoked). Go to
   [google-verification.md](google-verification.md).

**Fix**
- One user: nothing to do but wait for them to reconnect in Settings. Reconnecting replaces the token in Vault and
  sets the mailbox back to `connected`; queued emails resume on the next tick.
- If they do not reconnect within 3 days, email them once yourself and mention copy-to-send.

**Close:** the mailbox is `connected` again, or the user chose copy-to-send.
