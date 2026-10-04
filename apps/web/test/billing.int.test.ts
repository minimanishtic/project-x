// Exit check (BUILD_PLAN Phase 0): sign up, Stripe test checkout, webhook marks the subscription active.
// Real local DB, real Stripe signature verification (stripe-node), fake Stripe API responses (NEEDS-KEY: STRIPE_*).
import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import Stripe from "stripe";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { StripeAdapter } from "@app/integrations/stripe";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../../supabase/tests/helpers";
import { handleStripeEvent, hasActiveSubscription } from "../lib/billing";

const WEBHOOK_SECRET = "whsec_test_local_only";
let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let userId: string;
const subId = `sub_test_${Date.now()}`;
const customerId = `cus_test_${Date.now()}`;

function subscription(status: Stripe.Subscription.Status, periodEnd = Math.floor(Date.now() / 1000) + 30 * 86400) {
  return {
    id: subId,
    object: "subscription",
    customer: customerId,
    status,
    cancel_at_period_end: false,
    metadata: { userId },
    items: { object: "list", data: [{ id: "si_1", current_period_end: periodEnd, price: { id: "price_test_99" } }] },
  } as unknown as Stripe.Subscription;
}

function signed(adapter: StripeAdapter, event: object) {
  const payload = JSON.stringify(event);
  const header = Stripe.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET });
  return adapter.verifyWebhook(payload, header);
}

const adapter = new StripeAdapter({ secretKey: "sk_test_x", webhookSecret: WEBHOOK_SECRET, priceId: "price_test_99", appEnv: "local" });

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  userId = await createUser(pgc, "billing");
});
afterAll(async () => {
  await pgc.query(`delete from auth.users where id = $1`, [userId]);
  await pgc.query(`delete from processed_events where source = 'stripe' and event_id like 'evt_test_%'`);
  await pgc.end();
});

describe("Stripe checkout and webhooks", () => {
  it("creates a subscription-mode checkout session for the $99 price, tagged with the user", async () => {
    const create = vi.fn().mockResolvedValue({ url: "https://checkout.stripe.test/s", currency: "usd" });
    const fake = { checkout: { sessions: { create } } } as unknown as Stripe;
    const a = new StripeAdapter({ secretKey: "sk_test_x", webhookSecret: WEBHOOK_SECRET, priceId: "price_test_99", appEnv: "local" }, fake);
    const res = await a.createCheckoutSession({ userId, email: "u@test.local", customerId: null, successUrl: "http://s", cancelUrl: "http://c" });
    expect(res.url).toContain("checkout");
    expect(create.mock.calls[0]![0]).toMatchObject({
      mode: "subscription",
      line_items: [{ price: "price_test_99", quantity: 1 }],
      client_reference_id: userId,
      subscription_data: { metadata: { userId } },
    });
  });

  it("has no access before payment", async () => {
    expect(await hasActiveSubscription(db, userId)).toBe(false);
  });

  it("marks the subscription active from checkout.session.completed, and dedupes retries", async () => {
    const event = signed(adapter, {
      id: "evt_test_checkout_1",
      object: "event",
      type: "checkout.session.completed",
      data: { object: { id: "cs_1", object: "checkout.session", subscription: subId, client_reference_id: userId, metadata: { userId } } },
    });
    const retrieve = vi.fn().mockResolvedValue(subscription("active"));
    expect(await handleStripeEvent({ db, retrieveSubscription: retrieve }, event)).toBe("processed");
    expect(await hasActiveSubscription(db, userId)).toBe(true);
    const row = await pgc.query(`select status, stripe_customer_id, price_id from subscriptions where user_id = $1`, [userId]);
    expect(row.rows[0]).toEqual({ status: "active", stripe_customer_id: customerId, price_id: "price_test_99" });

    expect(await handleStripeEvent({ db, retrieveSubscription: retrieve }, event)).toBe("duplicate");
    expect(retrieve).toHaveBeenCalledTimes(1);
  });

  it("rejects a tampered payload", () => {
    const payload = JSON.stringify({ id: "evt_x", type: "checkout.session.completed", data: { object: {} } });
    const header = Stripe.webhooks.generateTestHeaderString({ payload, secret: WEBHOOK_SECRET });
    expect(() => adapter.verifyWebhook(payload.replace("evt_x", "evt_y"), header)).toThrow();
    expect(() => adapter.verifyWebhook(payload, null)).toThrow();
  });

  it("revokes access when the subscription is cancelled (maps the user by customer id)", async () => {
    const sub = subscription("canceled");
    sub.metadata = {};
    const event = signed(adapter, { id: "evt_test_deleted_1", object: "event", type: "customer.subscription.deleted", data: { object: { id: subId } } });
    await handleStripeEvent({ db, retrieveSubscription: async () => sub }, event);
    expect(await hasActiveSubscription(db, userId)).toBe(false);
  });

  it("lets Stripe retry when processing fails", async () => {
    const event = signed(adapter, { id: "evt_test_retry_1", object: "event", type: "customer.subscription.updated", data: { object: { id: subId } } });
    await expect(
      handleStripeEvent({ db, retrieveSubscription: async () => { throw new Error("stripe down"); } }, event),
    ).rejects.toThrow("stripe down");
    expect(await handleStripeEvent({ db, retrieveSubscription: async () => subscription("active") }, event)).toBe("processed");
    expect(await hasActiveSubscription(db, userId)).toBe(true);
  });

  it("treats an expired period as no access", async () => {
    expect(await hasActiveSubscription(db, userId, new Date(Date.now() + 60 * 86400 * 1000))).toBe(false);
  });

  it("resumes a campaign waiting for payment when the subscription activates (D18)", async () => {
    const c = await pgc.query(`insert into campaigns (user_id, state, paused_reason, payment_token_id) values ($1, 'paused', 'no_subscription', 'waitpoint_pay_1') returning id`, [userId]);
    const completeToken = vi.fn(async () => {});
    const event = signed(adapter, { id: "evt_test_resume_1", object: "event", type: "customer.subscription.updated", data: { object: { id: subId } } });
    await handleStripeEvent({ db, retrieveSubscription: async () => subscription("active"), completeToken }, event);
    expect(completeToken).toHaveBeenCalledWith("waitpoint_pay_1", expect.objectContaining({ paid: true }));
    await pgc.query(`delete from campaigns where id = $1`, [c.rows[0].id]);
  });

  it("refuses a live Stripe key outside production", async () => {
    const live = new StripeAdapter({ secretKey: "sk_live_x", webhookSecret: WEBHOOK_SECRET, priceId: "p", appEnv: "staging" });
    await expect(live.createCheckoutSession({ userId, email: null, customerId: null, successUrl: "s", cancelUrl: "c" })).rejects.toThrow(
      "Refusing a live Stripe key",
    );
  });
});
