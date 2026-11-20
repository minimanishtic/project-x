-- Audit P4 (2026-11-20): campaigns.counters_json was read, changed in code and written back while three company
-- pipelines run at once, so increments were lost. These functions change one key inside a single UPDATE, which takes
-- the row lock, so concurrent calls are applied one after another. Service role only.
create or replace function public.bump_campaign_counter(p_campaign uuid, p_key text, p_by numeric default 1)
returns numeric
language sql
security definer
set search_path = ''
volatile
as $$
  update public.campaigns c
  set counters_json = jsonb_set(coalesce(c.counters_json, '{}'::jsonb), array[p_key], to_jsonb(coalesce((c.counters_json ->> p_key)::numeric, 0) + p_by))
  where c.id = p_campaign
  returning (c.counters_json ->> p_key)::numeric;
$$;
revoke all on function public.bump_campaign_counter(uuid, text, numeric) from public, anon, authenticated;
grant execute on function public.bump_campaign_counter(uuid, text, numeric) to service_role;

-- Sets one key to a value that was counted from rows (contacts, tailored CVs), so a rerun cannot inflate it.
create or replace function public.set_campaign_counter(p_campaign uuid, p_key text, p_value numeric)
returns void
language sql
security definer
set search_path = ''
volatile
as $$
  update public.campaigns c
  set counters_json = jsonb_set(coalesce(c.counters_json, '{}'::jsonb), array[p_key], to_jsonb(p_value))
  where c.id = p_campaign;
$$;
revoke all on function public.set_campaign_counter(uuid, text, numeric) from public, anon, authenticated;
grant execute on function public.set_campaign_counter(uuid, text, numeric) to service_role;
