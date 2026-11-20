import { readFileSync, readdirSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { FixtureStore, MemoryLedger } from "../src/base";
import { RazorpayAdapter, accessStatusOf, isAmex, razorpaySignature, snapshotFromRazorpay, type RazorpayConfig } from "../src/razorpay";

// Fixtures: fixtures/razorpay/README.md (recorded/ from the 2026-10-13 test-mode run; the rest hand-written).
const FIX = resolve(import.meta.dirname, "../../../fixtures/razorpay");
const fixture = (name: string) => readFileSync(join(FIX, name), "utf8");
const json = (body: string | object, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
const ctx = { userId: "u1", campaignId: null, step: "billing" };
const cfg: RazorpayConfig = { keyId: "rzp_test_abc", keySecret: "secret_xyz", webhookSecret: "fixture_webhook_secret", planId: "plan_00000000000001", appEnv: "local" };

async function rt(mode: "off" | "record" | "replay" = "off", dir?: string) {
  return { mode, fixtures: new FixtureStore(dir ?? (await mkdtemp(join(tmpdir(), "rzp-")))), ledger: new MemoryLedger(), retry: { sleep: async () => {}, random: () => 0 } };
}
const headers = (h: Record<string, string>) => new Headers(h);

describe("RazorpayAdapter API calls", () => {
  it("creates a subscription on the plan with basic auth, 120 monthly cycles and the user id in notes", async () => {
    const created = JSON.parse(fixture("recorded/subscription-created.json"));
    const f = vi.fn().mockResolvedValue(json(created));
    const r = await new RazorpayAdapter(await rt(), cfg, f).createSubscription({ userId: "u1" }, ctx);
    expect(r).toEqual({ subscriptionId: created.id, url: created.short_url });
    expect(created.status).toBe("created");
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe("https://api.razorpay.com/v1/subscriptions");
    expect(init.method).toBe("POST");
    expect(init.headers.authorization).toBe(`Basic ${Buffer.from("rzp_test_abc:secret_xyz").toString("base64")}`);
    expect(JSON.parse(init.body)).toEqual({ plan_id: "plan_00000000000001", total_count: 120, quantity: 1, customer_notify: true, notes: { userId: "u1" } });
  });

  it("fetches a subscription and maps it to access status, period end and checkout url", async () => {
    const f = vi.fn().mockResolvedValue(json(fixture("recorded/subscription-active.json")));
    const s = await new RazorpayAdapter(await rt(), cfg, f).fetchSubscription("sub_00000000000001", ctx);
    expect(f.mock.calls[0]![0]).toBe("https://api.razorpay.com/v1/subscriptions/sub_00000000000001");
    const act = JSON.parse(fixture("recorded/subscription-active.json"));
    expect(s).toMatchObject({ status: "active", providerStatus: "active", customerId: act.customer_id ?? null, planId: act.plan_id, userId: "USER_ID", checkoutUrl: null });
    expect(s.currentPeriodEnd).toBe(new Date(act.current_end * 1000).toISOString());
    const created = JSON.parse(fixture("recorded/subscription-created.json"));
    expect(snapshotFromRazorpay(created).checkoutUrl).toBe(created.short_url);
  });

  it("maps a recorded cancelled subscription to no access and keeps no customer contact details", () => {
    const s = snapshotFromRazorpay(JSON.parse(fixture("recorded/subscription-cancelled.json")));
    expect(s).toMatchObject({ status: "canceled", providerStatus: "cancelled", userId: "USER_ID", checkoutUrl: null });
    expect(JSON.stringify(s)).not.toMatch(/customer@example|\+10000000000/);
  });

  it("recognises Amex by its documented name or a short code, and not other networks (webhooks send 'MC')", () => {
    for (const n of ["American Express", "AMEX", "amex", "AE"]) expect(isAmex(n)).toBe(true);
    for (const n of ["MC", "MasterCard", "Visa", "VISA", "RuPay", "", null]) expect(isAmex(n)).toBe(false);
  });

  it("maps every documented Razorpay status; only active grants access", () => {
    expect(Object.fromEntries(["created", "authenticated", "active", "pending", "halted", "cancelled", "completed", "expired", "paused"].map((s) => [s, accessStatusOf(s)]))).toEqual({
      created: "incomplete", authenticated: "incomplete", active: "active", pending: "past_due", halted: "unpaid",
      cancelled: "canceled", completed: "canceled", expired: "incomplete_expired", paused: "paused",
    });
  });

  it("fetches a payment's card network, null for non-card payments", async () => {
    const f = vi.fn().mockImplementationOnce(async () => json({ id: "pay_1", method: "card", card: { network: "Visa" } })).mockImplementationOnce(async () => json({ id: "pay_2", method: "upi" }));
    const a = new RazorpayAdapter(await rt(), cfg, f);
    expect(await a.fetchCardNetwork("pay_1", ctx)).toBe("Visa");
    expect(await a.fetchCardNetwork("pay_2", ctx)).toBeNull();
    expect(f.mock.calls[0]![0]).toBe("https://api.razorpay.com/v1/payments/pay_1");
  });

  it("cancels at cycle end or immediately", async () => {
    const f = vi.fn().mockImplementation(async () => json(fixture("recorded/subscription-active.json")));
    const a = new RazorpayAdapter(await rt(), cfg, f);
    await a.cancelSubscription("sub_1", { atPeriodEnd: true }, ctx);
    await a.cancelSubscription("sub_1", { atPeriodEnd: false }, ctx);
    expect(f.mock.calls[0]![0]).toBe("https://api.razorpay.com/v1/subscriptions/sub_1/cancel");
    expect(JSON.parse(f.mock.calls[0]![1].body)).toEqual({ cancel_at_cycle_end: true });
    expect(JSON.parse(f.mock.calls[1]![1].body)).toEqual({ cancel_at_cycle_end: false });
  });

  it("refuses a live key outside production and reports missing keys", async () => {
    const f = vi.fn();
    await expect(new RazorpayAdapter(await rt(), { ...cfg, keyId: "rzp_live_abc" }, f).fetchSubscription("sub_1", ctx)).rejects.toThrow(/live Razorpay key/);
    await expect(new RazorpayAdapter(await rt(), { ...cfg, keySecret: undefined }, f).fetchSubscription("sub_1", ctx)).rejects.toThrow(/RAZORPAY_KEY_SECRET/);
    await expect(new RazorpayAdapter(await rt(), { ...cfg, planId: undefined }, f).createSubscription({ userId: "u1" }, ctx)).rejects.toThrow(/RAZORPAY_PLAN_ID/);
    expect(f).not.toHaveBeenCalled();
  });

  it("puts a time limit on every call; with no inline retries a timeout fails once and is retryable (D129)", async () => {
    const f = vi.fn().mockImplementation(async (_u: string, init: { signal: AbortSignal }) => {
      expect(init.signal).toBeInstanceOf(AbortSignal);
      return await new Promise<Response>((_res, rej) => init.signal.addEventListener("abort", () => rej(init.signal.reason)));
    });
    const r = { ...(await rt()), retry: { maxAttempts: 1 } };
    await expect(new RazorpayAdapter(r, { ...cfg, timeoutMs: 50 }, f).fetchSubscription("sub_1", ctx)).rejects.toMatchObject({ name: "TimeoutError" });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("retries 5xx and treats 400 as terminal, keeping only Razorpay's description", async () => {
    const f = vi.fn().mockResolvedValueOnce(json({}, 503)).mockResolvedValueOnce(json(fixture("recorded/subscription-active.json")));
    await expect(new RazorpayAdapter(await rt(), cfg, f).fetchSubscription("sub_1", ctx)).resolves.toMatchObject({ status: "active" });
    expect(f).toHaveBeenCalledTimes(2);
    const bad = vi.fn().mockResolvedValue(json({ error: { code: "BAD_REQUEST_ERROR", description: "The id provided does not exist" } }, 400));
    await expect(new RazorpayAdapter(await rt(), cfg, bad).fetchSubscription("sub_x", ctx)).rejects.toMatchObject({ errorClass: "terminal", message: expect.stringContaining("does not exist") });
  });

  it("does not repeat a request that creates something: a second subscription or plan could be made (audit I1)", async () => {
    const f = vi.fn().mockResolvedValueOnce(json({}, 503)).mockResolvedValue(json(fixture("recorded/subscription-created.json")));
    await expect(new RazorpayAdapter(await rt(), cfg, f).createSubscription({ userId: "u1" }, ctx)).rejects.toMatchObject({ errorClass: "retryable", status: 503 });
    expect(f).toHaveBeenCalledTimes(1);
    const p = vi.fn().mockResolvedValueOnce(json({}, 502)).mockResolvedValue(json({ id: "plan_1" }));
    await expect(new RazorpayAdapter(await rt(), cfg, p).createPlan({ name: "n", amountMinor: 9900, currency: "USD", description: "d", notes: {} }, ctx)).rejects.toMatchObject({ status: 502 });
    expect(p).toHaveBeenCalledTimes(1);
  });

  it("records a response and replays it without a network call or keys (fixture mode)", async () => {
    const dir = await mkdtemp(join(tmpdir(), "rzp-rec-"));
    const f = vi.fn().mockResolvedValue(json({ entity: "collection", count: 1, items: [JSON.parse(fixture("recorded/plan.json"))] }));
    const recorded = await new RazorpayAdapter(await rt("record", dir), cfg, f).listPlans(ctx);
    const none = vi.fn();
    const replayed = await new RazorpayAdapter(await rt("replay", dir), { ...cfg, keyId: undefined, keySecret: undefined }, none).listPlans(ctx);
    expect(replayed).toEqual(recorded);
    expect(replayed[0]).toMatchObject({ id: JSON.parse(fixture("recorded/plan.json")).id, period: "monthly", interval: 1, item: { amount: 9900, currency: "USD" } });
    expect(none).not.toHaveBeenCalled();
    // The recorded file holds no key or secret.
    const folder = join(dir, "razorpay", "plans.list");
    const files = readdirSync(folder);
    expect(files).toHaveLength(1);
    const text = readFileSync(join(folder, files[0]!), "utf8");
    for (const s of ["secret_xyz", "rzp_test_abc", Buffer.from("rzp_test_abc:secret_xyz").toString("base64")]) expect(text).not.toContain(s);
  });
});

describe("RazorpayAdapter webhook verification", () => {
  // A real subscription.activated body from the 2026-10-13 test-mode run (personal data replaced).
  const raw = fixture("recorded/webhook-subscription-activated.json");
  // Reference value computed independently (Python hmac/sha256) over the fixture file's exact bytes.
  const SIG = "24c12b12d1af2e227a23bc448ec8b802be63688ac8534d1d2affba339ef499bb";
  const adapter = async () => new RazorpayAdapter(await rt(), cfg, vi.fn());

  it("computes HMAC-SHA256 hex over the raw body with the webhook secret", () => {
    expect(razorpaySignature(raw, "fixture_webhook_secret")).toBe(SIG);
  });

  it("accepts a correctly signed event and returns its id, type and subscription", async () => {
    expect((await adapter()).verifyWebhook(raw, headers({ "x-razorpay-signature": SIG, "x-razorpay-event-id": "evt_1" }))).toEqual({
      id: "evt_1", type: "subscription.activated", subscriptionId: JSON.parse(raw).payload.subscription.entity.id,
      payment: { id: JSON.parse(raw).payload.payment.entity.id, method: "card", cardNetwork: "MC" },
    });
  });

  it("reads the payment and its card network when the event carries one", async () => {
    const body = JSON.stringify({ event: "subscription.charged", payload: { subscription: { entity: { id: "sub_1" } }, payment: { entity: { id: "pay_1", method: "card", card: { network: "American Express" } } } } });
    expect((await adapter()).verifyWebhook(body, headers({ "x-razorpay-signature": razorpaySignature(body, "fixture_webhook_secret"), "x-razorpay-event-id": "evt_2" })).payment).toEqual({
      id: "pay_1", method: "card", cardNetwork: "American Express",
    });
    const noPayment = JSON.stringify({ event: "subscription.updated", payload: { subscription: { entity: { id: "sub_1" } } } });
    expect((await adapter()).verifyWebhook(noPayment, headers({ "x-razorpay-signature": razorpaySignature(noPayment, "fixture_webhook_secret"), "x-razorpay-event-id": "evt_3" })).payment).toBeNull();
  });

  it("rejects a tampered body, a wrong secret, and missing headers", async () => {
    const a = await adapter();
    expect(() => a.verifyWebhook(raw.replace("active", "halted"), headers({ "x-razorpay-signature": SIG, "x-razorpay-event-id": "evt_1" }))).toThrow(/does not match/);
    expect(() => a.verifyWebhook(raw, headers({ "x-razorpay-signature": razorpaySignature(raw, "other"), "x-razorpay-event-id": "evt_1" }))).toThrow(/does not match/);
    expect(() => a.verifyWebhook(raw, headers({ "x-razorpay-event-id": "evt_1" }))).toThrow(/Missing X-Razorpay-Signature/);
    expect(() => a.verifyWebhook(raw, headers({ "x-razorpay-signature": SIG }))).toThrow(/x-razorpay-event-id/);
    expect(() => a.verifyWebhook(raw, headers({ "x-razorpay-signature": "short", "x-razorpay-event-id": "evt_1" }))).toThrow(/does not match/);
  });

  it("needs the webhook secret", async () => {
    expect(() => new RazorpayAdapter({ mode: "off", fixtures: new FixtureStore(), ledger: new MemoryLedger() }, { ...cfg, webhookSecret: undefined }).verifyWebhook(raw, headers({}))).toThrow(/RAZORPAY_WEBHOOK_SECRET/);
  });
});

describe("create-plan script", () => {
  it("defines $99/month in USD and recognises only its own plan", async () => {
    const { PLAN, isOurPlan } = await import("../../../scripts/razorpay-create-plan");
    expect(PLAN).toMatchObject({ amountMinor: 9900, currency: "USD" });
    const plan = JSON.parse(fixture("recorded/plan.json"));
    expect(isOurPlan(plan)).toBe(true);
    expect(isOurPlan({ ...plan, item: { ...plan.item, currency: "INR" } })).toBe(false);
    expect(isOurPlan({ ...plan, notes: {} })).toBe(false);
  });
});

describe("webhook timing check (D129)", () => {
  it("passes only when every request started a run, the slowest is under 5 s and p95 under 2 s", async () => {
    const { summarize } = await import("../../../scripts/webhook-timing");
    const fast = Array.from({ length: 20 }, (_, i) => ({ ms: 200 + i * 10, ok: true }));
    expect(summarize(fast)).toMatchObject({ count: 20, ok: 20, p50: 290, p95: 380, max: 390, pass: true });
    expect(summarize([...fast.slice(1), { ms: 5200, ok: true }]).pass).toBe(false);
    expect(summarize([...fast.slice(1), { ms: 300, ok: false }]).pass).toBe(false);
    expect(summarize(Array.from({ length: 20 }, (_, i) => ({ ms: i < 18 ? 300 : 2500, ok: true }))).pass).toBe(false);
    expect(summarize([]).pass).toBe(false);
  });
});
