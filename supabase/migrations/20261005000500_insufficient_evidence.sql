-- A7 may find no credible problem from public evidence; the company gets its own status and a replacement is offered.
alter table public.user_companies drop constraint user_companies_status_check;
alter table public.user_companies add constraint user_companies_status_check
  check (status in ('proposed', 'rejected', 'researching', 'await_g3', 'await_g4', 'enriching', 'drafting',
                    'await_g5', 'sending', 'tracking', 'done', 'failed', 'no_contact_available', 'insufficient_evidence'));
