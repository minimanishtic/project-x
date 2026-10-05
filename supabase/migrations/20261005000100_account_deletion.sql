-- Account deletion (SPEC 7 retention, BUILD_PLAN 3.7): requested now, completed by a daily job within 7 days.
alter table public.profiles add column deletion_requested_at timestamptz;
-- Edit diffs for the feedback loop (SPEC 18, BUILD_PLAN 3.3): one row per user edit of a generated draft.
create table public.draft_edits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  entity text not null check (entity in ('assignment', 'outreach_message')),
  entity_id uuid not null,
  before_text text not null,
  after_text text not null,
  diff_json jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger set_updated_at before update on public.draft_edits for each row execute function public.set_updated_at();
alter table public.draft_edits enable row level security;
alter table public.draft_edits force row level security;
revoke all on public.draft_edits from anon, authenticated;
grant select on public.draft_edits to authenticated;
create policy draft_edits_owner_select on public.draft_edits for select to authenticated using (user_id = (select auth.uid()));
create index draft_edits_user_idx on public.draft_edits (user_id, created_at);
