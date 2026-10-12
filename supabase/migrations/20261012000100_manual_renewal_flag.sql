-- Amex cannot renew automatically for Indian merchant accounts (Razorpay support, 2026-10-12; Q39). A subscription
-- first paid with Amex is flagged so an admin renews it by hand with the 30-day activation (D123).
alter table public.subscriptions
  add column needs_manual_renewal boolean not null default false,
  add column card_network text;
