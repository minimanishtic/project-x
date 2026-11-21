-- D237 (2026-11-21): the note on a LinkedIn invitation is the user's choice. A free LinkedIn account can add a note to
-- only a few invitations a month, so the user tells us which kind of account they have and ticks, per invitation,
-- whether it goes with its note.
--   profiles.linkedin_plan            'free' or 'premium'; null until the user has said
--   outreach_messages.with_note       the user's choice for one invitation; null means "follow the account"
--                                     (Premium: with the note; free or not yet asked: without)
alter table public.profiles add column linkedin_plan text check (linkedin_plan in ('free', 'premium'));
alter table public.outreach_messages add column with_note boolean;
