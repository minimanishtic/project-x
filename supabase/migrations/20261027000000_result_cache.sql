-- Saved results of paid vendor calls (D179): a retried or restarted run reuses them instead of paying again.
-- Server only: RLS on, no client policies (global cache rule). Rows go with the user (on delete cascade).
create table public.result_cache (
  key text primary key,
  user_id uuid references auth.users (id) on delete cascade,
  vendor text not null,
  result_json jsonb not null,
  units numeric not null default 0,
  cost_usd numeric(12, 6) not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index result_cache_expires_at_idx on public.result_cache (expires_at);
create index result_cache_user_id_idx on public.result_cache (user_id);
alter table public.result_cache enable row level security;
revoke all on public.result_cache from anon, authenticated;

-- Per-run spend cap (D180): DEV_MAX_LLM_USD counts a campaign's LLM spend since its latest start or restart.
alter table public.campaigns add column run_started_at timestamptz not null default now();
