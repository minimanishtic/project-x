-- CV upload and parse status shown during onboarding (SPEC 4.1 stage 0, every async state visible).
alter table public.profiles
  add column cv_path text,
  add column cv_status text not null default 'none' check (cv_status in ('none', 'uploaded', 'parsing', 'parsed', 'failed')),
  add column cv_error text;
-- Gate reminders (SPEC 4.2): when each reminder went out.
alter table public.gates
  add column reminded_24h_at timestamptz,
  add column reminded_72h_at timestamptz;
