-- Audit P1 and W7 (2026-11-20): a company the pipeline stops on purpose had no status of its own. It was shown as
-- "Failed: our team is on it", or it carried on (Gate 3: after three briefs the user did not approve, the pipeline
-- went on to roles and outreach anyway). 'stopped' is a deliberate stop; stop_reason says why, in a short code:
--   brief_not_approved   no brief was approved in three rounds
--   needs_review         a draft failed its checks and needs a person
--   data_source_refused  a data source refused the request (plan or account limit); a retry would not help
alter table public.user_companies drop constraint user_companies_status_check;
alter table public.user_companies add constraint user_companies_status_check
  check (status in ('proposed', 'rejected', 'researching', 'await_g3', 'await_g4', 'enriching', 'drafting',
                    'await_g5', 'sending', 'tracking', 'done', 'failed', 'no_contact_available', 'insufficient_evidence',
                    'stopped'));
alter table public.user_companies add column stop_reason text;
