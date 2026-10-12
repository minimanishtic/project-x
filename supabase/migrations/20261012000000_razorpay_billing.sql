-- Razorpay billing (BUILD_PLAN S.3, D98, D122). Stripe columns stay, unused.
-- provider: which system owns the row. 'manual' = admin activation for concierge users (no charge).
alter table public.subscriptions
  add column provider text not null default 'stripe' check (provider in ('stripe', 'razorpay', 'manual')),
  add column razorpay_subscription_id text unique,
  add column razorpay_customer_id text,
  -- The provider's own status (e.g. Razorpay 'authenticated', 'halted'); `status` holds the mapped access status.
  add column provider_status text;

comment on column public.subscriptions.provider is 'stripe | razorpay | manual (admin activation for concierge users, D122)';
