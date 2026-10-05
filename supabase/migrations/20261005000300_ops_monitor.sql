-- Phase 5.3: data the SPEC 17 monitor needs.
-- Gate resume latency = resumed_at (workflow picked the decision up) - decided_at (user or admin decided).
alter table public.gates add column resumed_at timestamptz;
create index gates_decided_unresumed on public.gates (decided_at) where status = 'decided' and resumed_at is null;
-- Critic fail rate per agent: did the first draft pass the critic?
alter table public.agent_runs add column critic_passed_first boolean;
-- Monitor de-duplication and "sustained for 15 min" state. Server-only like every app_settings row.
insert into public.app_settings (key, value_json) values ('monitor_state', '{}'::jsonb) on conflict (key) do nothing;
-- Gates decided before this column existed count as resumed (otherwise the first monitor run alerts on history).
update public.gates set resumed_at = decided_at where status = 'decided' and resumed_at is null;
