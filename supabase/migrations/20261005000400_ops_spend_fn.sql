-- Phase 5.3: per-campaign live spend vs budget for the cost alert (SPEC 16, 17). Service role only.
create or replace function public.ops_campaign_spend()
returns table (campaign_id uuid, user_id uuid, state text, budget_usd numeric, spent_usd numeric)
language sql
security definer
set search_path = ''
stable
as $$
  select c.id, c.user_id, c.state, c.budget_usd, coalesce(sum(l.cost_usd) filter (where not l.is_fixture), 0)
  from public.campaigns c
  left join public.usage_ledger l on l.campaign_id = c.id
  where c.state <> 'closed'
  group by c.id;
$$;
revoke all on function public.ops_campaign_spend() from public, anon, authenticated;
grant execute on function public.ops_campaign_spend() to service_role;
