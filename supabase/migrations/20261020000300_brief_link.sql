-- D158: the brief reaches the recipient as a link in the first email, not an attachment. One unguessable token per
-- company in a user's list; the public page /b/<token> shows the latest released version of that company's brief.
-- Created when outreach is drafted. Deleted with the row (account deletion cascades from auth.users).
alter table public.user_companies add column brief_token text unique
  check (brief_token is null or brief_token ~ '^[A-Za-z0-9_-]{32}$');
