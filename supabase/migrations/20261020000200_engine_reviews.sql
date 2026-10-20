-- Founder review of engine items still marked DRAFT (D149). One row per item per engine function. The item key is
-- stable across versions; content_hash records what was reviewed, so an edited item shows as changed since review.
-- Server-only: admin pages use the service role, clients get nothing.
create table public.engine_reviews (
  id uuid primary key default gen_random_uuid(),
  function text not null,
  item_key text not null,
  status text not null check (status in ('open', 'approved', 'needs_change')),
  note text not null default '',
  content_hash text not null,
  engine_version text not null,
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (function, item_key)
);

create trigger set_updated_at before update on public.engine_reviews for each row execute function public.set_updated_at();

alter table public.engine_reviews enable row level security;
alter table public.engine_reviews force row level security;
revoke all on public.engine_reviews from anon, authenticated;
