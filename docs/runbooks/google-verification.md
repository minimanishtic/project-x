# Google verification issue

**How you find out:** an email from Google about the OAuth app; users report "This app is blocked" or an
"unverified app" screen; many `gmail_revoked_daily` at once.

**Background:** gmail.send is a Sensitive scope, so the app needs Google verification before real users connect
(no security assessment; that is for Restricted scopes). In "Testing" status only listed test users can connect and
their refresh tokens last 7 days. We also ask for `openid email` to learn the address.

**Do**
1. Pause Gmail onboarding: there is no feature flag yet, so tell users to keep using copy-to-send. Existing
   connected mailboxes keep working unless Google revoked tokens.
2. Read Google's message and reply in the Google Cloud console (Manish's account). Typical asks: privacy policy
   link on the verified domain, a demo video of the consent flow, justification for gmail.send ("send approved
   outreach from the user's own address; we never read mail").
3. If tokens were revoked in bulk, the dispatcher has already paused those mailboxes and emailed users.

**Do not** request extra Gmail scopes to work around a problem; Restricted scopes need a paid security assessment.

**Close:** verification approved or the issue resolved in the console; users can connect again.
