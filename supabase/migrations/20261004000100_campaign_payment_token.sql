-- D18: payment happens after Gate 1 and before shortlisting. An unpaid campaign waits on this token; the Stripe
-- webhook completes it when the subscription becomes active.
alter table public.campaigns add column payment_token_id text;
-- Which problem the current assignment answers, and the storage path of each rendered document.
alter table public.user_companies add column selected_problem_id uuid references public.problem_statements (id);
alter table public.outreach_messages add column claim_ids text[] not null default '{}';
