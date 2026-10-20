-- C5 concierge hold (D136): when the user can act on a gate. Null while the gate's drafts are held for admin review,
-- set when the gate opens for a non-held gate, or when an admin releases the drafts. Gate-ready emails, the 24 h and
-- 72 h reminders and the daily digest count only gates with ready_at set, so a held gate never emails the user.
alter table public.gates add column ready_at timestamptz;
update public.gates set ready_at = created_at;
comment on column public.gates.ready_at is 'When the user can act: null while drafts are held for concierge review (C5)';
