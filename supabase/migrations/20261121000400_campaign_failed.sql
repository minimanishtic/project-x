-- Audit P5 (2026-11-20): when a campaign's own run failed after its retries, no state was set. The user saw
-- "shortlisting" forever and could not start a new cycle. 'failed' says so; resume_state keeps the state it was in.
-- A failed campaign is still open (one open cycle per user), so the user cannot start another until an admin closes
-- it or it is resumed.
alter table public.campaigns drop constraint campaigns_state_check;
alter table public.campaigns add constraint campaigns_state_check
  check (state in ('draft', 'onboarding', 'shortlisting', 'await_g2', 'active', 'paused', 'closed', 'failed'));
