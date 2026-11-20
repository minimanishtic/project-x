-- Audit W2 (2026-11-20): nothing stopped two open cycles for one user. Two requests at once each saw "no open cycle",
-- each inserted a campaign and each started a run. One open (not closed) campaign per user is now a rule of the table;
-- the second insert fails with a unique violation and the route answers "already active".
create unique index campaigns_one_open_per_user on public.campaigns (user_id) where state <> 'closed';
