-- Audit I2 and W8 (2026-11-20): spend was added up in code from fetched rows. The API returns at most 1,000 rows a
-- request, so the budget caps and the admin cost page stopped counting at 1,000 ledger rows. These functions sum in
-- SQL instead, as ops_campaign_spend already does. Fixture rows are never counted as spend. Service role only.

-- Live spend, optionally for one campaign (or only calls outside any campaign), one vendor, and since a time.
create or replace function public.ledger_spend(
  p_campaign uuid default null,
  p_vendor text default null,
  p_since timestamptz default null,
  p_no_campaign boolean default false
)
returns numeric
language sql
security definer
set search_path = ''
stable
as $$
  select coalesce(sum(l.cost_usd), 0)
  from public.usage_ledger l
  where not l.is_fixture
    and (p_vendor is null or l.vendor = p_vendor)
    and (p_since is null or l.created_at >= p_since)
    and case
          when p_no_campaign then l.campaign_id is null
          when p_campaign is null then true
          else l.campaign_id = p_campaign
        end;
$$;
revoke all on function public.ledger_spend(uuid, text, timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.ledger_spend(uuid, text, timestamptz, boolean) to service_role;

-- One row per vendor for a campaign: live spend and the number of fixture calls (admin cost page).
create or replace function public.campaign_cost_by_vendor(p_campaign uuid)
returns table (vendor text, live_usd numeric, fixture_calls bigint)
language sql
security definer
set search_path = ''
stable
as $$
  select l.vendor, coalesce(sum(l.cost_usd) filter (where not l.is_fixture), 0), count(*) filter (where l.is_fixture)
  from public.usage_ledger l
  where l.campaign_id = p_campaign
  group by l.vendor;
$$;
revoke all on function public.campaign_cost_by_vendor(uuid) from public, anon, authenticated;
grant execute on function public.campaign_cost_by_vendor(uuid) to service_role;

-- One row per user: live spend since a time (admin metrics page, cost per paying user).
create or replace function public.user_spend_since(p_since timestamptz)
returns table (user_id uuid, live_usd numeric)
language sql
security definer
set search_path = ''
stable
as $$
  select l.user_id, sum(l.cost_usd)
  from public.usage_ledger l
  where not l.is_fixture and l.user_id is not null and l.created_at >= p_since
  group by l.user_id;
$$;
revoke all on function public.user_spend_since(timestamptz) from public, anon, authenticated;
grant execute on function public.user_spend_since(timestamptz) to service_role;
