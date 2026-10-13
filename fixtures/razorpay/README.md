Razorpay fixtures. Ids are from Razorpay TEST mode; personal data is replaced with placeholders.

recorded/ (from the test-mode run of 2026-10-13, `pnpm billing:e2e`):
- plan.json: GET /v1/plans/:id, raw response (the $99/month USD plan).
- subscription-created.json: POST /v1/subscriptions, as stored by the adapter (only the fields it parses).
- subscription-cancelled.json: GET /v1/subscriptions/:id after the cancel, raw response; customer_email and
  customer_contact replaced with placeholders, notes.userId with USER_ID.

Hand-written from the documented shapes (no live capture yet; accessed 2026-10-12):
- subscription-active.json, subscription-halted.json: the run's subscription was fetched only after it had moved
  to pending, and test mode could not simulate a successful renewal (Q42).
- webhook-subscription-activated.json: webhook bodies are verified and processed but not stored.
Docs: https://razorpay.com/docs/api/payments/subscriptions/fetch-subscription-id/ and
https://razorpay.com/docs/webhooks/subscriptions/
