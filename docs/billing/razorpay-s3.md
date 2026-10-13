# Razorpay billing (BUILD_PLAN S.3), 12 to 13 Oct 2026

Summary of the Razorpay work, the test-mode runs and the support conversations. Decisions are D98, D122 to D127;
questions Q39 to Q42 (docs/DECISIONS.md, docs/QUESTIONS.md). No personal data, keys or secrets in this file.

## Goal
Replace Stripe with Razorpay for the $99/month USD subscription (D98), test mode only. Customers are US-based and pay
with international cards; the merchant account is Indian.

## Feasibility (docs, then Razorpay support)
- Docs: Subscriptions support USD plans and international cards once international payments are enabled; settlement
  is always in INR (https://razorpay.com/docs/payments/subscriptions/faqs/).
- Razorpay support, 2026-10-12 (Q39, closed): Subscriptions can auto-charge international Visa and Mastercard; 3DS only
  on the first payment, renewals need no OTP; American Express does not support international recurring payments for
  Indian accounts; test mode supports USD and recurring simulation without enabling international payments.
- Razorpay support follow-up, 2026-10-12: Subscriptions is already active on the live account; Amex is not enabled on
  the account; international settlement T+7 working days with a FIRC per payment; refunds carry no extra processing
  fee (whether the original fee is returned is unconfirmed).
- Fees (D124): 0.9% recurring + 3% card + 1% Chargeback Guarantee, each plus 18% GST = about 5.78%, about $5.72 of each
  $99, leaving about $93.28 before any currency conversion markup (unconfirmed: check the first live settlement report).

## What was built (D122)
- A `BillingProvider` interface and a Razorpay adapter over REST v1 (basic auth, no SDK, no new dependency). The Stripe
  code stays in the repo, unused.
- Plan created by `pnpm billing:create-plan` (test keys only). Test plan `plan_Tn0ohQ8rI7gURa`, $99/month USD.
- Checkout creates a subscription (120 monthly cycles, our user id in notes) and sends the user to Razorpay's hosted
  `short_url`.
- Access: while Razorpay status is `active`, and also while `pending` (a failed renewal being retried; D126). Removed at
  `halted`.
- Webhooks: HMAC-SHA256 signature over the raw body; dedupe on `razorpay:{event_id}`; the subscription is re-read from
  Razorpay as the source of truth; late events about an older subscription cannot remove current access.
- Cancel: an active subscription cancels at the end of the paid period; a failed or retrying one cancels immediately
  so Razorpay stops retrying the card (D125); account deletion cancels immediately.
- Manual 30-day activation by an admin for concierge users (Q40: 30 days approved).
- Amex (D123): hiding Amex at checkout is not possible (Razorpay's checkout network setting does not apply to recurring
  payments, and the hosted page takes no settings). Pricing page and checkout say "Pay by Visa or Mastercard". An Amex
  payment would flag the account for manual 30-day renewal; the check matches short codes too (D127).
- Two migrations (provider columns; manual renewal flag), applied locally only.
- Keys in `.env.local` (test mode): `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`,
  `RAZORPAY_PLAN_ID`.
- `pnpm billing:e2e start | status | cancel | abandon`: a test-mode check against the local database that records
  Razorpay responses. It refuses live keys and non-local databases.

## Test-mode runs (local app behind a Cloudflare quick tunnel)

### Run 1: `sub_TnLbPkryr2vw5q`, Mastercard 5104 0155 5555 5558
- First payment `pay_TnLiUlEakKXB2f` captured, $99 USD, international.
- Activation was never received: the activation webhooks went to a dead tunnel URL (quick-tunnel URLs change on
  restart). Razorpay retries missed events for up to 24 hours on its own schedule; whether retries follow an updated
  URL is undocumented.
- Every "Charge this now" and "Attempt retry" failed without creating a payment (renewal invoice
  `inv_TnMA3GNofwxO9d` stayed issued). Our record: `past_due`, then `canceled` after the cancel.
- Bug found and fixed: a user whose renewal had failed could not cancel (D125).

### Run 2: `sub_TnMqF1Gs3HK6Q7`, Mastercard 5312 6865 5677 9641 (listed on Razorpay's US test-card page)
- Activation from live webhooks: verified. First payment `pay_TnMzDK2GTodD3H` captured at 11:05:29 UTC (invoice
  `inv_TnMqFfGZ3gqp9y`); `subscription.authenticated`, `.activated` and `.charged` processed at 11:05:48; our record
  went `created` to `active`, matching Razorpay. Razorpay resent events whose first reply was slow (about 14 seconds
  during dev-server warm-up); duplicates were skipped.
- Renewal: not verified. "Charge this now" at about 11:14 UTC created invoice `inv_TnN8jTXUKTDOBM` and payment
  `pay_TnN8lc9muAx7gh` (11:14:31), which stayed `authorized` and was never captured (polled every 30 seconds for
  9 minutes). The subscription went `pending`; `subscription.pending` arrived at 11:14:41; access stayed on (D126).

### Findings
- Webhook `card.network` uses short codes (`"MC"`) where the API docs say `"MasterCard"`. Amex's code is unknown (D127).
- Test mode's 3DS step is a pop-up demo bank page that waits for Success or Failure.
- Raw API responses include the customer's email and phone. The app does not store them; committed fixtures use
  placeholders.
- Razorpay itself sends the customer SMS and email for subscription events (`customer_notify: true`), even in test
  mode.

### Tests
- Unit: `packages/core/test/access.test.ts` is a new file with 3 tests for the access rule (D126); adapter tests cover
  signatures, status mapping, Amex codes and fixture replay.
- Integration: the D126 check is an assertion added to an existing test in `apps/web/test/razorpay-billing.int.test.ts`
  ("cancels a failed renewal immediately...": after the `pending` event, access is still on). It is not a separate test.
- Fixtures in `fixtures/razorpay/recorded/` come from the real runs, with personal data replaced by placeholders. Only
  `subscription-halted.json` is still hand-written.
- `pnpm verify` at commit `4b75da3`: 240 unit and 163 integration tests passed.

## Razorpay support chat, 2026-10-13
- Escalated to the subscriptions specialist team: ticket 21372582. The reply goes to the registered email.
- Questions sent:
  a. Why the renewal payment `pay_TnN8lc9muAx7gh` stayed `authorized` and was not captured.
  b. Which test card an Indian merchant account should use to test a successful renewal of a USD subscription on an
     international card (the India test page lists only the 5104 cards; 5312 and 4384 appear on the US docs).
  c. Why card 5104 0155 5555 5558 created no renewal payment.
  d. Whether live international renewals are captured automatically, or need anything from us.
  e. The full list of webhook `card.network` codes, including Amex.
  f. Webhook retries: answered by the docs (https://razorpay.com/docs/webhooks/faqs.md, fetched 2026-10-13): 5-second
     timeout, then resend; at-least-once delivery; retries with exponential backoff for 24 hours; the webhook is
     disabled after 24 hours of failures. Still open for support: do retries go to an updated webhook URL?
- To add to the ticket: which card statement descriptor does a US cardholder see? (Q41)
- Support asked whether we use the Subscriptions API. Answer given: yes (plans, subscriptions, fetch and cancel through
  the API; the customer authorises on `short_url`; the renewal was triggered from the dashboard). The first payment ID
  sent to support was `pay_TnMzDK2GTodD3H`, which is correct.
- `sub_TnMqF1Gs3HK6Q7` is kept pending for their investigation. Card tokens expire 3 days after creation (about
  16 Oct); cancel it after support replies or by then.

## Open questions
- Q41, brand: checkout, Razorpay's SMS and email, and possibly card statements show the merchant as "Promere". The
  card statement descriptor is unverified (test mode has no statements). Option: set `customer_notify` off and send
  lifecycle emails ourselves. Waits on the brand decision.
- Q42, renewal: a successful renewal (captured, `subscription.charged`, period extended) is unverified. Waiting on
  ticket 21372582.
- D124: currency conversion markup; whether the fee is returned on a refund.

## Before launch
Ordered as the S.3 launch critical path in docs/BUILD_PLAN.md (D130, superseding D128): a (built, D129), test-key deploy to
`<project>.vercel.app`, deploy checks (unauthenticated 400, 20-request timing), c, d, e, b (live).
a. Webhook replies within 5 seconds on Vercel, including cold starts (about 14 seconds was seen locally during
   dev-server warm-up; Razorpay times out at 5 seconds and resends).
b. The webhook URL is the Vercel production domain, not a preview URL, with separate test-mode and live-mode webhooks.
c. Re-enable the test-mode webhook if Razorpay disabled it while the tunnel was down (disabled after 24 hours of
   failures).
d. A successful renewal verified (Q42) before the first customer's renewal date.
e. The brand decision (Q41) made before any live payment.

## Repo status
Branch `build/v1`. The tunnel is stopped. The local dev server runs without webhook capture, and captured webhook
bodies are deleted (2026-10-13).
