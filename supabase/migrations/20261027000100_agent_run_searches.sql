-- Web searches per agent run (D183): how many ran and which failed (error codes such as max_uses_exceeded).
alter table public.agent_runs add column web_searches integer not null default 0;
alter table public.agent_runs add column search_errors text[] not null default '{}';
