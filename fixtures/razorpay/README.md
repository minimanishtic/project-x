Razorpay fixtures. Ids are from Razorpay TEST mode. Personal data (email, contact, card holder name, our user id)
is replaced with placeholders: customer@example.test, +10000000000, Test Customer, USER_ID.

recorded/ (real responses and webhook bodies from the test-mode runs of 2026-10-13):
- plan.json: GET /v1/plans/:id (the $99/month USD plan).
- subscription-created.json: POST /v1/subscriptions, as stored by the adapter (only the fields it parses).
- subscription-active.json: the subscription entity inside the real subscription.activated webhook.
- subscription-cancelled.json: GET /v1/subscriptions/:id after a cancel.
- webhook-subscription-activated.json, webhook-subscription-charged.json, webhook-subscription-pending.json:
  verified webhook bodies (captured locally with RAZORPAY_CAPTURE_WEBHOOKS, D127). Note card.network is "MC".

Hand-written from the documented shape (no live capture; accessed 2026-10-12):
- subscription-halted.json: test mode never reached halted.
Docs: https://razorpay.com/docs/api/payments/subscriptions/fetch-subscription-id/
