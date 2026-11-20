// Razorpay billing (BUILD_PLAN S.3, D122): real local DB, real signature verification, Razorpay API answered from
// doc-shaped fixtures (fixtures/razorpay; not recorded live yet, NEEDS-KEY: RAZORPAY_KEY_ID).
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { FixtureStore, MemoryLedger } from "@app/integrations/base";
import type { BillingProvider, ProviderSubscription } from "@app/integrations/billing";
import { RazorpayAdapter, razorpaySignature, snapshotFromRazorpay } from "@app/integrations/razorpay";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../../supabase/tests/helpers";
import { reconcileRazorpaySubscriptions } from "@app/integrations/billing/events";
import {
  adminActivateSubscription, adminDeactivateManual, cancelRazorpayAtPeriodEnd, handleRazorpayEvent, hasActiveSubscription, startRazorpayCheckout,
} from "../lib/billing";

const FIX = resolve(import.meta.dirname, "../../../fixtures/razorpay");
const SECRET = "fixture_webhook_secret";
// Real active subscription from the 2026-10-13 test-mode run (fixtures/razorpay/README.md).
const ACTIVE = JSON.parse(readFileSync(join(FIX, "recorded/subscription-active.json"), "utf8")) as { customer_id: string | null; plan_id: string };
let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let userId: string, admin: string, concierge: string, paying: string;
const tag = Date.now().toString(36);
const subId = `sub_it${tag}`;

/**
 * Fixture subscription for this user and id, with the given status. States whose access depends on the paid period
 * (active, and pending per D126) get a period end 30 days from now; the recorded current_end is a fixed date
 * (2026-11-12) and made the pending test fail once that date had passed.
 */
function sub(status: string, id = subId, owner = userId): ProviderSubscription {
  const raw = JSON.parse(readFileSync(join(FIX, "recorded/subscription-active.json"), "utf8"));
  const inPaidPeriod = status === "active" || status === "pending";
  return snapshotFromRazorpay({ ...raw, id, status, notes: { userId: owner }, current_end: inPaidPeriod ? Math.floor(Date.now() / 1000) + 30 * 86400 : raw.current_end });
}

function fakeProvider(state: { current: ProviderSubscription }): BillingProvider & { calls: string[] } {
  const calls: string[] = [];
  return {
    name: "razorpay",
    calls,
    createSubscription: async ({ userId: u }) => { calls.push(`create:${u}`); return { subscriptionId: state.current.subscriptionId, url: "https://rzp.io/i/fixture01" }; },
    fetchSubscription: async (id) => { calls.push(`fetch:${id}`); return state.current.subscriptionId === id ? state.current : { ...state.current, subscriptionId: id }; },
    cancelSubscription: async (id, o) => { calls.push(`cancel:${id}:${o.atPeriodEnd}`); },
    fetchCardNetwork: async (id) => { calls.push(`card:${id}`); return "American Express"; },
    verifyWebhook: () => { throw new Error("not used"); },
  };
}

const verifier = new RazorpayAdapter({ mode: "off", fixtures: new FixtureStore(), ledger: new MemoryLedger() }, { keyId: "rzp_test_x", keySecret: "s", webhookSecret: SECRET, planId: "plan_1", appEnv: "local" });
function signedEvent(eventId: string, event: string, id = subId, payment?: object) {
  const body = JSON.stringify({ entity: "event", account_id: "acc_1", event, contains: ["subscription"], payload: { subscription: { entity: { id, status: "x" } }, ...(payment ? { payment: { entity: payment } } : {}) }, created_at: 1 });
  return verifier.verifyWebhook(body, new Headers({ "x-razorpay-signature": razorpaySignature(body, SECRET), "x-razorpay-event-id": eventId }));
}

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  [userId, admin, concierge, paying] = await Promise.all([createUser(pgc, "rzp"), createUser(pgc, "rzpadm"), createUser(pgc, "rzpcon"), createUser(pgc, "rzppay")]);
  await pgc.query(`update profiles set concierge = false where user_id = any($1)`, [[userId, paying]]);
  await pgc.query(`update profiles set concierge = true where user_id = $1`, [concierge]);
});
afterAll(async () => {
  await pgc.query(`delete from auth.users where id = any($1)`, [[userId, admin, concierge, paying]]);
  await pgc.query(`delete from processed_events where source = 'razorpay' and event_id like 'razorpay:evt_it${tag}%'`);
  await pgc.end();
});

describe("Razorpay checkout and webhooks", () => {
  const state = { current: sub("created") };
  const provider = fakeProvider(state);
  const deps = () => ({ db, provider });

  it("creates a subscription on checkout and stores it as not yet paid", async () => {
    const r = await startRazorpayCheckout(deps(), userId);
    expect(r).toEqual({ url: "https://rzp.io/i/fixture01" });
    const row = (await pgc.query(`select provider, razorpay_subscription_id, status, provider_status from subscriptions where user_id = $1`, [userId])).rows[0];
    expect(row).toEqual({ provider: "razorpay", razorpay_subscription_id: subId, status: "incomplete", provider_status: "created" });
    expect(await hasActiveSubscription(db, userId)).toBe(false);
  });

  it("reuses the subscription still awaiting authorisation instead of creating a second one", async () => {
    state.current = { ...sub("created"), checkoutUrl: "https://rzp.io/i/fixture01" };
    provider.calls.length = 0;
    expect(await startRazorpayCheckout(deps(), userId)).toEqual({ url: "https://rzp.io/i/fixture01" });
    expect(provider.calls).toEqual([`fetch:${subId}`]);
  });

  it("activates access from a signed webhook, resumes the waiting campaign, and dedupes razorpay:{event_id}", async () => {
    const camp = (await pgc.query(`insert into campaigns (user_id, state, paused_reason, payment_token_id) values ($1,'paused','no_subscription','tok_it') returning id`, [userId])).rows[0].id;
    state.current = sub("active");
    const completeToken = vi.fn(async () => {});
    const ev = signedEvent(`evt_it${tag}a`, "subscription.activated");
    expect(await handleRazorpayEvent({ db, provider, completeToken }, ev)).toBe("processed");
    expect(await hasActiveSubscription(db, userId)).toBe(true);
    expect(completeToken).toHaveBeenCalledWith("tok_it", { paid: true, subscription: subId });
    const row = (await pgc.query(`select status, provider_status, razorpay_customer_id, price_id from subscriptions where user_id = $1`, [userId])).rows[0];
    expect(row).toEqual({ status: "active", provider_status: "active", razorpay_customer_id: ACTIVE.customer_id ?? null, price_id: ACTIVE.plan_id });
    expect((await pgc.query(`select 1 from processed_events where source='razorpay' and event_id=$1`, [`razorpay:evt_it${tag}a`])).rowCount).toBe(1);
    expect(await handleRazorpayEvent({ db, provider, completeToken }, ev)).toBe("duplicate");
    expect(completeToken).toHaveBeenCalledTimes(1);
    await pgc.query(`delete from campaigns where id = $1`, [camp]);
  });

  it("ignores a late event about an older subscription while the current one is active", async () => {
    state.current = { ...sub("expired", "sub_old_it"), userId };
    expect(await handleRazorpayEvent({ db, provider }, signedEvent(`evt_it${tag}b`, "subscription.expired", "sub_old_it"))).toBe("ignored");
    expect(await hasActiveSubscription(db, userId)).toBe(true);
  });

  it("refuses a second checkout while active", async () => {
    expect(await startRazorpayCheckout(deps(), userId)).toMatchObject({ status: 409 });
  });

  it("cancels at the end of the period: access stays until Razorpay reports cancelled", async () => {
    state.current = sub("active");
    expect(await cancelRazorpayAtPeriodEnd(deps(), userId)).toEqual({ ok: true, immediate: false });
    expect(provider.calls).toContain(`cancel:${subId}:true`);
    expect(await hasActiveSubscription(db, userId)).toBe(true);
    await handleRazorpayEvent({ db, provider }, signedEvent(`evt_it${tag}c`, "subscription.charged"));
    expect((await pgc.query(`select cancel_at_period_end from subscriptions where user_id=$1`, [userId])).rows[0].cancel_at_period_end).toBe(true);
    state.current = sub("cancelled");
    await handleRazorpayEvent({ db, provider }, signedEvent(`evt_it${tag}d`, "subscription.cancelled"));
    expect(await hasActiveSubscription(db, userId)).toBe(false);
  });

  it("revokes access when retries run out (halted)", async () => {
    state.current = sub("active");
    await handleRazorpayEvent({ db, provider }, signedEvent(`evt_it${tag}e`, "subscription.activated"));
    state.current = sub("halted");
    await handleRazorpayEvent({ db, provider }, signedEvent(`evt_it${tag}f`, "subscription.halted"));
    expect(await hasActiveSubscription(db, userId)).toBe(false);
    expect((await pgc.query(`select status from subscriptions where user_id=$1`, [userId])).rows[0].status).toBe("unpaid");
  });

  it("cancels a failed renewal immediately so no later retry charges the card (D125)", async () => {
    state.current = sub("pending");
    await handleRazorpayEvent({ db, provider }, signedEvent(`evt_it${tag}p`, "subscription.pending"));
    expect((await pgc.query(`select status from subscriptions where user_id=$1`, [userId])).rows[0].status).toBe("past_due");
    // D126: access stays on while Razorpay retries.
    expect(await hasActiveSubscription(db, userId)).toBe(true);
    provider.calls.length = 0;
    expect(await cancelRazorpayAtPeriodEnd(deps(), userId)).toEqual({ ok: true, immediate: true });
    expect(provider.calls).toEqual([`cancel:${subId}:false`]);
    expect((await pgc.query(`select status, provider_status from subscriptions where user_id=$1`, [userId])).rows[0]).toEqual({ status: "canceled", provider_status: "cancelled" });
    expect(await cancelRazorpayAtPeriodEnd(deps(), userId)).toMatchObject({ status: 409 });
  });

  it("lets Razorpay retry when processing fails (dedupe marker removed)", async () => {
    const failing = { ...provider, fetchSubscription: async () => { throw new Error("razorpay down"); } };
    const ev = signedEvent(`evt_it${tag}g`, "subscription.charged");
    await expect(handleRazorpayEvent({ db, provider: failing }, ev)).rejects.toThrow("razorpay down");
    state.current = sub("active");
    expect(await handleRazorpayEvent({ db, provider }, ev)).toBe("processed");
  });

  it("ignores non-subscription events", async () => {
    const body = JSON.stringify({ event: "payment.captured", payload: {} });
    const ev = verifier.verifyWebhook(body, new Headers({ "x-razorpay-signature": razorpaySignature(body, SECRET), "x-razorpay-event-id": `evt_it${tag}h` }));
    expect(await handleRazorpayEvent({ db, provider }, ev)).toBe("ignored");
  });
});

describe("Amex payers are flagged for manual renewal (D123)", () => {
  let amexUser: string;
  const amexSub = `sub_amex${tag}`;
  it("flags a subscription paid with American Express once, and not one paid with Visa", async () => {
    amexUser = await createUser(pgc, "rzpamex");
    await pgc.query(`update profiles set concierge = false where user_id = $1`, [amexUser]);
    const state = { current: sub("active", amexSub, amexUser) };
    const provider = fakeProvider(state);
    await handleRazorpayEvent({ db, provider }, signedEvent(`evt_it${tag}v`, "subscription.activated", amexSub, { id: "pay_v", method: "card", card: { network: "Visa" } }));
    let row = (await pgc.query(`select needs_manual_renewal, card_network from subscriptions where user_id=$1`, [amexUser])).rows[0];
    expect(row).toEqual({ needs_manual_renewal: false, card_network: "Visa" });
    await handleRazorpayEvent({ db, provider }, signedEvent(`evt_it${tag}x`, "subscription.charged", amexSub, { id: "pay_x", method: "card", card: { network: "American Express" } }));
    await handleRazorpayEvent({ db, provider }, signedEvent(`evt_it${tag}y`, "subscription.charged", amexSub, { id: "pay_y", method: "card" }));
    expect(provider.calls).toContain("card:pay_y"); // network missing in the payload: fetched from the payment
    row = (await pgc.query(`select needs_manual_renewal, card_network from subscriptions where user_id=$1`, [amexUser])).rows[0];
    expect(row).toEqual({ needs_manual_renewal: true, card_network: "American Express" });
    expect((await pgc.query(`select 1 from audit_log where subject_user_id=$1 and action='subscription.amex_manual_renewal'`, [amexUser])).rowCount).toBe(1);
  });

  it("lets an admin renew a flagged (non-concierge) account for 30 days from the end of the paid period", async () => {
    const end = (await pgc.query(`select current_period_end from subscriptions where user_id=$1`, [amexUser])).rows[0].current_period_end as Date;
    const r = await adminActivateSubscription({ db }, admin, amexUser, 30);
    expect(r).toMatchObject({ ok: true });
    expect(new Date((r as { until: string }).until).getTime()).toBe(end.getTime() + 30 * 86_400_000);
    const row = (await pgc.query(`select provider, needs_manual_renewal from subscriptions where user_id=$1`, [amexUser])).rows[0];
    expect(row).toEqual({ provider: "manual", needs_manual_renewal: true });
    // The failed Amex renewal that follows must not take the manual access away.
    const provider = fakeProvider({ current: sub("halted", amexSub, amexUser) });
    expect(await handleRazorpayEvent({ db, provider }, signedEvent(`evt_it${tag}z`, "subscription.halted", amexSub))).toBe("ignored");
    expect(await hasActiveSubscription(db, amexUser)).toBe(true);
    await pgc.query(`delete from auth.users where id = $1`, [amexUser]);
  });
});

describe("Manual activation by an admin (D122, D146)", () => {
  it("activates a concierge user for 30 days with an audit row, and can end it", async () => {
    const now = new Date();
    const r = await adminActivateSubscription({ db }, admin, concierge, 30, now);
    expect(r).toMatchObject({ ok: true });
    expect(await hasActiveSubscription(db, concierge)).toBe(true);
    const row = (await pgc.query(`select provider, status from subscriptions where user_id=$1`, [concierge])).rows[0];
    expect(row).toEqual({ provider: "manual", status: "active" });
    expect((await pgc.query(`select 1 from audit_log where subject_user_id=$1 and action='subscription.manual_activated'`, [concierge])).rowCount).toBe(1);
    expect(await adminDeactivateManual(db, admin, concierge)).toEqual({ ok: true });
    expect(await hasActiveSubscription(db, concierge)).toBe(false);
  });

  it("activates a user who is not on concierge review (D146), with reason admin_grant", async () => {
    const volunteer = await createUser(pgc, "rzpvol");
    try {
      expect((await pgc.query(`select concierge from profiles where user_id=$1`, [volunteer])).rows[0].concierge).toBe(false);
      expect(await adminActivateSubscription({ db }, admin, volunteer)).toMatchObject({ ok: true });
      const a = await pgc.query(`select after_json from audit_log where subject_user_id=$1 and action='subscription.manual_activated'`, [volunteer]);
      expect(a.rows[0].after_json.reason).toBe("admin_grant");
      expect(await adminDeactivateManual(db, admin, volunteer)).toEqual({ ok: true });
    } finally {
      await pgc.query(`delete from auth.users where id = $1`, [volunteer]);
    }
  });

  it("refuses users with an active paid subscription", async () => {
    await pgc.query(`insert into subscriptions (user_id, provider, status, current_period_end, razorpay_subscription_id) values ($1,'razorpay','active', now() + interval '10 days', $2)`, [paying, `sub_pay${tag}`]);
    expect(await adminActivateSubscription({ db }, admin, paying)).toEqual({ error: "This user already has an active paid subscription." });
    expect(await adminDeactivateManual(db, admin, paying)).toEqual({ error: "No manual activation to end." });
  });
});

// Audit W1: after the user paid but before the webhook landed (or if it failed), the page still offered "Subscribe" and
// a click created a second subscription while the first kept charging, untracked.
describe("checkout never starts a second paid subscription (audit W1)", () => {
  let u: string;
  const id = `sub_w1${tag}`;
  const state = { current: null as unknown as ProviderSubscription };
  let provider: ReturnType<typeof fakeProvider>;
  const pending = async () => {
    await pgc.query(`delete from subscriptions where user_id=$1`, [u]);
    await pgc.query(`insert into subscriptions (user_id, provider, razorpay_subscription_id, provider_status, status) values ($1,'razorpay',$2,'created','incomplete')`, [u, id]);
    provider = fakeProvider(state);
  };
  beforeAll(async () => {
    u = await createUser(pgc, "rzpw1");
  });
  afterAll(async () => {
    await pgc.query(`delete from auth.users where id=$1`, [u]);
  });

  it("when Razorpay shows the subscription authorised, stores that and says the payment is being confirmed", async () => {
    await pending();
    state.current = sub("authenticated", id, u);
    expect(await startRazorpayCheckout({ db, provider }, u)).toEqual({ confirming: true, active: false });
    expect(provider.calls.filter((c) => c.startsWith("create"))).toEqual([]);
    expect((await pgc.query(`select provider_status, razorpay_subscription_id from subscriptions where user_id=$1`, [u])).rows[0]).toEqual({ provider_status: "authenticated", razorpay_subscription_id: id });
  });

  it("when Razorpay shows it active, gives access at once and resumes the waiting campaign", async () => {
    await pending();
    const camp = (await pgc.query(`insert into campaigns (user_id, state, paused_reason, payment_token_id) values ($1,'paused','no_subscription','tok_w1') returning id`, [u])).rows[0].id;
    state.current = sub("active", id, u);
    const completeToken = vi.fn(async () => {});
    expect(await startRazorpayCheckout({ db, provider, completeToken }, u)).toEqual({ confirming: true, active: true });
    expect(provider.calls.filter((c) => c.startsWith("create"))).toEqual([]);
    expect(await hasActiveSubscription(db, u)).toBe(true);
    expect(completeToken).toHaveBeenCalledWith("tok_w1", { paid: true, subscription: id });
    await pgc.query(`delete from campaigns where id=$1`, [camp]);
  });

  it("refuses a new checkout while a payment on the existing subscription is being retried or it is paused", async () => {
    for (const status of ["halted", "paused"]) {
      await pending();
      state.current = sub(status, id, u);
      expect(await startRazorpayCheckout({ db, provider }, u)).toMatchObject({ status: 409, error: expect.stringMatching(/cancel it in settings/i) });
      expect(provider.calls.filter((c) => c.startsWith("create"))).toEqual([]);
    }
  });

  it("starts a new subscription only when the old one has ended", async () => {
    for (const status of ["cancelled", "expired", "completed"]) {
      await pending();
      state.current = sub(status, id, u);
      expect(await startRazorpayCheckout({ db, provider }, u)).toEqual({ url: "https://rzp.io/i/fixture01" });
      expect(provider.calls.filter((c) => c.startsWith("create"))).toEqual([`create:${u}`]);
    }
  });
});

// Audit I5: the "processed" marker was written before the work and removed on failure. A run killed in between left
// the marker, Razorpay's resend was treated as a duplicate, and nothing compared the subscription with Razorpay later.
describe("no payment event is lost (audit I5)", () => {
  let u: string;
  const id = `sub_i5${tag}`;
  const state = { current: null as unknown as ProviderSubscription };
  beforeAll(async () => {
    u = await createUser(pgc, "rzpi5");
    await pgc.query(`insert into subscriptions (user_id, provider, razorpay_subscription_id, provider_status, status) values ($1,'razorpay',$2,'created','incomplete')`, [u, id]);
  });
  afterAll(async () => {
    await pgc.query(`delete from audit_log where subject_user_id=$1`, [u]);
    await pgc.query(`delete from auth.users where id=$1`, [u]);
  });

  it("marks an event as processed only after the subscription is stored, so a run that dies midway is processed on the resend", async () => {
    state.current = sub("active", id, u);
    const base = fakeProvider(state);
    const key = `razorpay:evt_it${tag}i5`;
    const marked = async () => (await pgc.query(`select 1 from processed_events where source='razorpay' and event_id=$1`, [key])).rowCount;
    let markedDuringWork: number | null = null;
    const provider = { ...base, fetchSubscription: async (...a: Parameters<typeof base.fetchSubscription>) => { markedDuringWork = await marked(); return base.fetchSubscription(...a); } };
    const ev = signedEvent(`evt_it${tag}i5`, "subscription.charged", id);
    expect(await handleRazorpayEvent({ db, provider }, ev)).toBe("processed");
    expect(markedDuringWork).toBe(0);
    expect(await marked()).toBe(1);
    expect(await handleRazorpayEvent({ db, provider }, ev)).toBe("duplicate");
  });

  it("the daily check brings a subscription back in line with Razorpay and records what changed", async () => {
    // Our row says not paid; Razorpay says active (the event never arrived).
    await pgc.query(`update subscriptions set status='incomplete', provider_status='created', current_period_end=null where user_id=$1`, [u]);
    state.current = sub("active", id, u);
    const provider = fakeProvider(state);
    const r = await reconcileRazorpaySubscriptions({ db, provider }, { onlyUserIds: [u] });
    expect(r).toEqual({ checked: 1, changed: [{ userId: u, subscriptionId: id, from: "created", to: "active" }], failed: [] });
    expect(await hasActiveSubscription(db, u)).toBe(true);
    expect((await pgc.query(`select after_json from audit_log where subject_user_id=$1 and action='subscription.reconciled'`, [u])).rows[0].after_json).toMatchObject({ from: "created", to: "active", subscription: id });
    // In line now: a second run changes nothing.
    expect(await reconcileRazorpaySubscriptions({ db, provider }, { onlyUserIds: [u] })).toEqual({ checked: 1, changed: [], failed: [] });
  });

  it("the daily check reports a subscription it could not read and goes on to the next", async () => {
    const provider = { ...fakeProvider(state), fetchSubscription: async () => { throw new Error("razorpay down"); } };
    expect(await reconcileRazorpaySubscriptions({ db, provider }, { onlyUserIds: [u] })).toEqual({ checked: 1, changed: [], failed: [{ userId: u, subscriptionId: id, error: "razorpay down" }] });
  });
});
