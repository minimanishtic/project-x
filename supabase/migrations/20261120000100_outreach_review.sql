-- D214: the reviewer's verdict on a set of outreach messages, kept on the first message of the set and shown to
-- the user at Gate 5: { mixed_quality, unresolved[], notes[] }. Null when there is nothing to show.
-- mixed_quality = the set still had a blocking problem after two tries and the user must edit it before sending.
alter table public.outreach_messages add column review_json jsonb;
