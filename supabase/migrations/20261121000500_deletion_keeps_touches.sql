-- Audit D2 (2026-11-20): contact_touches rows were deleted with the user, so the record that a person had already
-- been written to was lost and another user could be sent to the same person in the same week. The touch now stays
-- when the account is deleted, with no user on it. Owner-only row level security still applies: a row with no user
-- is visible to no client.
alter table public.contact_touches alter column user_id drop not null;
alter table public.contact_touches drop constraint contact_touches_user_id_fkey;
alter table public.contact_touches add constraint contact_touches_user_id_fkey
  foreign key (user_id) references auth.users (id) on delete set null;
