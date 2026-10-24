-- D164: role check during the shortlist, shown at Gate 2 as "Open role" or "No role yet". No AI calls.
-- role_check: 'open' (a posting with the user's focus words passed the hard filters), 'none' (checked, nothing open),
-- 'unknown' (the check failed; Gate 2 says roles were not checked). Null for rows shortlisted before this migration.
alter table public.user_companies
  add column role_check text check (role_check in ('open', 'none', 'unknown')),
  add column role_check_json jsonb,
  add column role_checked_at timestamptz;
