-- Characters cut from an agent's input to fit its budget (D184): a silent cut is now visible per run.
alter table public.agent_runs add column input_cut_chars integer not null default 0;
