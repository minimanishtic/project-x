-- Core schema (SPEC 7, v0.4). RLS on every table.
-- Access model (D46):
--   * Per-user tables: clients (authenticated) get SELECT on their own rows through RLS.
--     All writes go through server code using the secret key, so every write is validated and audited.
--     Exception: profiles allows the owner to UPDATE a fixed set of columns (column grants below).
--   * Global cache and server-only tables: RLS on, no client policies, and no client grants.
--   * Admin access is never a client policy; admin code runs server side with the secret key.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- per-user tables
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  email text,
  function text check (function in ('product', 'bd', 'sales', 'marketing', 'project_management', 'hr')),
  cv_json jsonb,
  seniority text,
  target_markets text[] not null default '{}'
    check (target_markets <@ array['US', 'IN']::text[]),
  preferences_json jsonb not null default '{}'::jsonb,
  compiled_filters_json jsonb,
  style_notes text,
  concierge boolean not null default true,
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  price_id text,
  status text not null default 'incomplete'
    check (status in ('incomplete', 'incomplete_expired', 'trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused')),
  cancel_at_period_end boolean not null default false,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.mailboxes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  email text not null,
  vault_secret_id uuid,
  status text not null default 'connected' check (status in ('connected', 'revoked')),
  daily_send_cap integer not null default 10 check (daily_send_cap between 0 and 50),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, email)
);

-- ---------------------------------------------------------------------------
-- global: engine versions
-- ---------------------------------------------------------------------------
create table public.engine_versions (
  id uuid primary key default gen_random_uuid(),
  function text not null,
  semver text not null,
  status text not null default 'draft' check (status in ('draft', 'released', 'retired')),
  config_json jsonb not null,
  eval_score numeric(5, 2),
  released_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (function, semver)
);

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  engine_version_id uuid references public.engine_versions (id),
  cycle_start timestamptz not null default now(),
  cycle_end timestamptz,
  state text not null default 'draft'
    check (state in ('draft', 'onboarding', 'shortlisting', 'await_g2', 'active', 'paused', 'closed')),
  paused_reason text check (paused_reason in ('cost_cap', 'token_revoked', 'user_pause', 'gate_timeout', 'no_subscription', 'admin')),
  resume_state text,
  caps_json jsonb not null default '{}'::jsonb,
  counters_json jsonb not null default '{"replacements_offered": 0, "replacements_used": 0}'::jsonb,
  budget_usd numeric(10, 2) not null default 30,
  run_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- global cache: companies, signals, problem statements, roles, contacts
-- ---------------------------------------------------------------------------
create table public.companies (
  id uuid primary key default gen_random_uuid(),
  domain text not null unique,
  name text not null,
  stage text,
  size text,
  hq text,
  hq_country text,
  markets text[] not null default '{}',
  careers_url text,
  ats_provider text not null default 'unknown' check (ats_provider in ('greenhouse', 'lever', 'ashby', 'other', 'unknown')),
  ats_slug text,
  brief_json jsonb,
  brief_refreshed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.company_signals (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  type text not null,
  value_json jsonb not null default '{}'::jsonb,
  source_url text not null,
  observed_at timestamptz not null,
  weight numeric(4, 3),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_companies (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  company_id uuid not null references public.companies (id),
  fit_score numeric(5, 2),
  fit_breakdown_json jsonb,
  why_you text,
  status text not null default 'proposed'
    check (status in ('proposed', 'rejected', 'researching', 'await_g3', 'await_g4', 'enriching', 'drafting',
                      'await_g5', 'sending', 'tracking', 'done', 'failed', 'no_contact_available')),
  is_replacement boolean not null default false,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campaign_id, company_id)
);

create table public.gates (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  user_company_id uuid references public.user_companies (id) on delete cascade,
  kind text not null check (kind in ('g1', 'g2', 'g3', 'g4', 'g5')),
  token_id text not null unique,
  status text not null default 'waiting' check (status in ('waiting', 'decided', 'timed_out')),
  data_json jsonb,
  decision_json jsonb,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- D16: Gates 1 and 2 belong to the campaign; Gates 3 to 5 belong to one user_company.
  constraint gates_company_scope check (
    (kind in ('g1', 'g2') and user_company_id is null) or
    (kind in ('g3', 'g4', 'g5') and user_company_id is not null)
  )
);

create table public.problem_statements (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  function text not null,
  statement text not null,
  evidence_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_problem_fits (
  id uuid primary key default gen_random_uuid(),
  user_company_id uuid not null references public.user_companies (id) on delete cascade,
  problem_statement_id uuid not null references public.problem_statements (id),
  matching_win_id text,
  selected boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_company_id, problem_statement_id)
);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  user_company_id uuid not null references public.user_companies (id) on delete cascade,
  version integer not null default 1,
  template_id text not null,
  body_json jsonb not null,
  file_path text,
  status text not null default 'draft' check (status in ('draft', 'admin_review', 'ready', 'approved', 'superseded')),
  released_to_user boolean not null default false,
  prompt_version text not null,
  engine_version_id uuid references public.engine_versions (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_company_id, version)
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  title text not null,
  url text not null,
  location text,
  country text,
  remote boolean,
  posted_at timestamptz,
  source text not null check (source in ('greenhouse', 'lever', 'ashby', 'careers_page', 'apify_indeed', 'apify_google_jobs', 'apify_naukri', 'fixture')),
  source_job_id text,
  dedup_hash text not null unique,
  raw_json jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.tailored_cvs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  role_id uuid not null references public.roles (id),
  version integer not null default 1,
  cv_json jsonb not null,
  fact_map_json jsonb not null,
  pdf_path text,
  docx_path text,
  status text not null default 'draft' check (status in ('draft', 'admin_review', 'ready', 'approved', 'superseded')),
  released_to_user boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, role_id, version)
);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  user_company_id uuid not null references public.user_companies (id) on delete cascade,
  role_id uuid not null references public.roles (id),
  status text not null default 'applied' check (status in ('applied', 'interviewing', 'offer', 'not_pursuing', 'rejected')),
  status_changed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, role_id)
);

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null,
  title text not null,
  email text,
  email_status text check (email_status in ('verified', 'unverified', 'unavailable')),
  source text not null default 'apollo',
  source_ref text,
  enriched_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.outreach_messages (
  id uuid primary key default gen_random_uuid(),
  user_company_id uuid not null references public.user_companies (id) on delete cascade,
  contact_id uuid not null references public.contacts (id),
  kind text not null check (kind in ('initial', 'follow_up_1', 'follow_up_2')),
  subject text,
  body text not null,
  status text not null default 'draft'
    check (status in ('draft', 'admin_review', 'approved', 'scheduled', 'sent', 'skipped', 'cancelled')),
  released_to_user boolean not null default false,
  eligible_at timestamptz,
  followup_confirmed_at timestamptz,
  scheduled_at timestamptz,
  sent_at timestamptz,
  gmail_message_id text,
  thread_ref text,
  reply_type text check (reply_type in ('interested', 'not_now', 'referral', 'no')),
  reply_marked_at timestamptz,
  idempotency_key text generated always as ('send:' || id::text) stored unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_company_id, contact_id, kind)
);

create table public.suppression_list (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  reason text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.contact_touches (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references public.contacts (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  touched_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.usage_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  campaign_id uuid references public.campaigns (id) on delete set null,
  step text not null,
  vendor text not null,
  units numeric(14, 4) not null default 0,
  cost_usd numeric(12, 6) not null default 0,
  is_fixture boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.agent_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete set null,
  campaign_id uuid references public.campaigns (id) on delete set null,
  agent text not null,
  prompt_version text not null,
  engine_version_id uuid references public.engine_versions (id),
  input_hash text not null,
  output_json jsonb,
  critic_score numeric(5, 2),
  cost_usd numeric(12, 6) not null default 0,
  trace_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  name text not null,
  props_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users (id) on delete set null,
  subject_user_id uuid references auth.users (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  before_json jsonb,
  after_json jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.processed_events (
  id uuid primary key default gen_random_uuid(),
  source text not null,
  event_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source, event_id)
);

create table public.app_settings (
  key text primary key,
  value_json jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.app_settings (key, value_json) values ('global_send_pause', 'false'::jsonb);

-- ---------------------------------------------------------------------------
-- indexes (SPEC 7)
-- ---------------------------------------------------------------------------
create index user_companies_campaign_status_idx on public.user_companies (campaign_id, status);
create index outreach_messages_status_scheduled_idx on public.outreach_messages (status, scheduled_at);
create index contacts_company_title_idx on public.contacts (company_id, title);
create index roles_company_posted_idx on public.roles (company_id, posted_at);
create index usage_ledger_user_created_idx on public.usage_ledger (user_id, created_at);
create index usage_ledger_campaign_idx on public.usage_ledger (campaign_id);
create index gates_campaign_status_idx on public.gates (campaign_id, status);
create index contact_touches_contact_touched_idx on public.contact_touches (contact_id, touched_at);
create index contact_touches_company_touched_idx on public.contact_touches (company_id, touched_at);
create index problem_statements_company_function_idx on public.problem_statements (company_id, function);
create index company_signals_company_idx on public.company_signals (company_id, observed_at);
create index campaigns_user_idx on public.campaigns (user_id, state);
create index agent_runs_campaign_idx on public.agent_runs (campaign_id);
create index events_user_name_idx on public.events (user_id, name, created_at);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'subscriptions', 'mailboxes', 'engine_versions', 'campaigns', 'companies', 'company_signals',
    'user_companies', 'gates', 'problem_statements', 'user_problem_fits', 'assignments', 'roles', 'tailored_cvs',
    'applications', 'contacts', 'outreach_messages', 'suppression_list', 'contact_touches', 'usage_ledger',
    'agent_runs', 'events', 'audit_log', 'processed_events', 'app_settings'
  ] loop
    execute format('create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()', t);
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS: enable everywhere, revoke client privileges, then grant narrowly
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'profiles', 'subscriptions', 'mailboxes', 'engine_versions', 'campaigns', 'companies', 'company_signals',
    'user_companies', 'gates', 'problem_statements', 'user_problem_fits', 'assignments', 'roles', 'tailored_cvs',
    'applications', 'contacts', 'outreach_messages', 'suppression_list', 'contact_touches', 'usage_ledger',
    'agent_runs', 'events', 'audit_log', 'processed_events', 'app_settings'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end;
$$;

-- Per-user read grants (rows filtered by the policies below).
grant select on public.profiles, public.subscriptions, public.campaigns, public.user_companies, public.gates,
  public.user_problem_fits, public.assignments, public.tailored_cvs, public.applications,
  public.usage_ledger, public.agent_runs, public.events, public.audit_log
  to authenticated;
-- mailboxes: never expose vault_secret_id to clients.
grant select (id, user_id, email, status, daily_send_cap, created_at, updated_at) on public.mailboxes to authenticated;
-- outreach_messages: no contact email lives here; contact details are projected server side at Gate 5 only.
grant select on public.outreach_messages to authenticated;
-- profiles: the owner may edit only these columns. role and concierge are server-controlled.
grant update (function, cv_json, seniority, target_markets, preferences_json, style_notes) on public.profiles to authenticated;

create policy profiles_owner_select on public.profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy profiles_owner_update on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy subscriptions_owner_select on public.subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy mailboxes_owner_select on public.mailboxes for select to authenticated
  using (user_id = (select auth.uid()));
create policy campaigns_owner_select on public.campaigns for select to authenticated
  using (user_id = (select auth.uid()));
create policy tailored_cvs_owner_select on public.tailored_cvs for select to authenticated
  using (released_to_user and user_id = (select auth.uid()));
create policy applications_owner_select on public.applications for select to authenticated
  using (user_id = (select auth.uid()));
create policy usage_ledger_owner_select on public.usage_ledger for select to authenticated
  using (user_id = (select auth.uid()));
create policy agent_runs_owner_select on public.agent_runs for select to authenticated
  using (user_id = (select auth.uid()));
create policy events_owner_select on public.events for select to authenticated
  using (user_id = (select auth.uid()));
create policy audit_log_owner_select on public.audit_log for select to authenticated
  using (subject_user_id = (select auth.uid()));

-- Tables owned through campaigns.
create or replace function public.owns_campaign(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.campaigns c where c.id = cid and c.user_id = (select auth.uid()));
$$;
create or replace function public.owns_user_company(ucid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_companies uc join public.campaigns c on c.id = uc.campaign_id
    where uc.id = ucid and c.user_id = (select auth.uid())
  );
$$;
revoke all on function public.owns_campaign(uuid), public.owns_user_company(uuid) from public, anon;
grant execute on function public.owns_campaign(uuid), public.owns_user_company(uuid) to authenticated;

create policy user_companies_owner_select on public.user_companies for select to authenticated
  using (public.owns_campaign(campaign_id));
create policy gates_owner_select on public.gates for select to authenticated
  using (public.owns_campaign(campaign_id));
create policy user_problem_fits_owner_select on public.user_problem_fits for select to authenticated
  using (public.owns_user_company(user_company_id));
create policy assignments_owner_select on public.assignments for select to authenticated
  using (released_to_user and public.owns_user_company(user_company_id));
-- Concierge hold (SPEC 4.3): assignments, CVs and emails become visible only after release
-- (immediately for non-concierge users, after admin QA for concierge users).
create policy outreach_owner_select on public.outreach_messages for select to authenticated
  using (released_to_user and public.owns_user_company(user_company_id));

-- Global cache and server-only tables (engine_versions, companies, company_signals, problem_statements, roles,
-- contacts, suppression_list, contact_touches, processed_events, app_settings): no client policies, no grants.

-- ---------------------------------------------------------------------------
-- profile row on first sign-in (BUILD_PLAN 0.6)
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id, email) values (new.id, new.email)
  on conflict (user_id) do nothing;
  return new;
end;
$$;
revoke all on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
