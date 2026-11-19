-- Contacts and outreach without Apollo (D208, D211).

-- A contact can be a person research found on LinkedIn: no email, keyed on the profile link (source 'linkedin',
-- source_ref = the profile link). Server-only like the rest of the table: no client policies, no grants.
alter table public.contacts add column linkedin_url text;
create index contacts_source_ref_idx on public.contacts (source, source_ref);

-- Each outreach message belongs to a channel. LinkedIn messages are sent by the user by hand; the Gmail sender
-- only picks up channel 'email'.
alter table public.outreach_messages
  add column channel text not null default 'email'
  constraint outreach_messages_channel_check check (channel in ('email', 'linkedin'));

-- The do-not-contact list can hold a person known only by their profile link.
alter table public.suppression_list alter column email drop not null;
alter table public.suppression_list add column linkedin_url text unique;
alter table public.suppression_list
  add constraint suppression_list_has_key check (email is not null or linkedin_url is not null);
