-- D144: no concierge review by default. New users get drafts straight away, so a gate's 7-day clock and the user's view
-- start on the same day (Q47). The hold (C5) still applies to any user an admin sets to concierge = true.
-- Existing rows are left as they are.
alter table public.profiles alter column concierge set default false;
