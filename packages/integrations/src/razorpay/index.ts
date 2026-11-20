// Razorpay adapter (BUILD_PLAN S.3, D98, D122). Test mode until Manish activates live mode (no real charges).
// REST over fetch with HTTP basic auth (key_id:key_secret); no SDK (D122). Docs (accessed 2026-10-12):
//   Create a plan: POST /v1/plans                 https://razorpay.com/docs/api/payments/subscriptions/create-plan/
//   Fetch all plans: GET /v1/plans                https://razorpay.com/docs/api/payments/subscriptions/fetch-all-plans/
//   Create a subscription: POST /v1/subscriptions  https://razorpay.com/docs/api/payments/subscriptions/create-subscription/
//   Fetch a subscription: GET /v1/subscriptions/:id https://razorpay.com/docs/api/payments/subscriptions/fetch-subscription-id/
//   Cancel: POST /v1/subscriptions/:id/cancel      https://razorpay.com/docs/api/payments/subscriptions/cancel-subscription/
//   Webhook signature and event id:               https://razorpay.com/docs/webhooks/validate-test/
//   Subscription webhook events:                  https://razorpay.com/docs/webhooks/subscriptions/
//   USD subscriptions, international cards:       https://razorpay.com/docs/payments/subscriptions/faqs/
//   Fetch a payment (card.network):              https://razorpay.com/docs/api/payments/fetch-with-id/
//   Hiding a card network is not possible for subscriptions (config not applicable to recurring payments):
//     https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/configure-payment-methods/sample-code/
//   Test key ids start with rzp_test_:            https://razorpay.com/docs/razorpay-n8n-node/troubleshooting-faqs/
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { callVendor, type AdapterRuntime, type CallContext } from "../base/call";
import { classifyHttpStatus, VendorError } from "../base/errors";
import type { AccessStatus, BillingProvider, HeaderSource, ProviderSubscription, VerifiedWebhookEvent } from "../billing";
import type { Fetch } from "../jobs/ats";

const BASE = "https://api.razorpay.com/v1";
const VENDOR = "razorpay";

export interface RazorpayConfig {
  keyId: string | undefined; // NEEDS-KEY: RAZORPAY_KEY_ID
  keySecret: string | undefined; // NEEDS-KEY: RAZORPAY_KEY_SECRET
  webhookSecret: string | undefined; // NEEDS-KEY: RAZORPAY_WEBHOOK_SECRET
  planId: string | undefined; // NEEDS-KEY: RAZORPAY_PLAN_ID
  appEnv: string;
  /** Time limit per Razorpay HTTP call (D129). A timeout is a retryable error; who retries is the caller's choice. */
  timeoutMs?: number;
}

/** Default time limit per Razorpay call. */
export const RAZORPAY_TIMEOUT_MS = 8000;

/** Monthly cycles a subscription runs for before it completes: 10 years. Docs allow up to 100 years. */
export const SUBSCRIPTION_TOTAL_COUNT = 120;

export const RazorpaySubscription = z.object({
  id: z.string(),
  plan_id: z.string().nullish(),
  customer_id: z.string().nullish(),
  status: z.string(),
  current_end: z.number().nullish(),
  short_url: z.string().nullish(),
  notes: z.union([z.record(z.string(), z.unknown()), z.array(z.unknown())]).nullish(),
});
export type RazorpaySubscription = z.infer<typeof RazorpaySubscription>;

export const RazorpayPlan = z.object({
  id: z.string(),
  period: z.string(),
  interval: z.number(),
  item: z.object({ name: z.string(), amount: z.number(), currency: z.string() }),
  notes: z.union([z.record(z.string(), z.unknown()), z.array(z.unknown())]).nullish(),
});
export type RazorpayPlan = z.infer<typeof RazorpayPlan>;
const PlanList = z.object({ items: z.array(RazorpayPlan) });
const Payment = z.object({ id: z.string(), method: z.string().nullish(), card: z.object({ network: z.string().nullish() }).nullish() });

/** Razorpay's network name for Amex in the API docs (fetch-with-id). */
export const AMEX = "American Express";

/**
 * Webhook payloads use short network codes: a live test-mode subscription.charged on 2026-10-13 carried
 * card.network "MC" where the API docs list "MasterCard". Amex's short code was not observed (Amex is not enabled on
 * the account), so both the documented name and the likely codes count. Not verified for Amex.
 */
export function isAmex(network: string | null | undefined): boolean {
  return !!network && ["american express", "amex", "ae"].includes(network.trim().toLowerCase());
}

/**
 * Razorpay statuses (created, authenticated, active, pending, halted, cancelled, completed, expired, paused) mapped to
 * our access status. Only active grants access. pending = a charge failed and is being retried; halted = retries ran out.
 */
export function accessStatusOf(status: string): AccessStatus {
  switch (status) {
    case "active":
      return "active";
    case "pending":
      return "past_due";
    case "halted":
      return "unpaid";
    case "cancelled":
    case "completed":
      return "canceled";
    case "expired":
      return "incomplete_expired";
    case "paused":
      return "paused";
    default:
      return "incomplete"; // created, authenticated, anything new
  }
}

export function snapshotFromRazorpay(s: RazorpaySubscription): ProviderSubscription {
  const notes = s.notes && !Array.isArray(s.notes) ? s.notes : {};
  return {
    provider: "razorpay",
    subscriptionId: s.id,
    customerId: s.customer_id ?? null,
    planId: s.plan_id ?? null,
    status: accessStatusOf(s.status),
    providerStatus: s.status,
    currentPeriodEnd: s.current_end ? new Date(s.current_end * 1000).toISOString() : null,
    userId: typeof notes.userId === "string" ? notes.userId : null,
    checkoutUrl: s.status === "created" ? (s.short_url ?? null) : null,
  };
}

/** HMAC-SHA256 of the raw body with the webhook secret, hex (docs: validate-test). Exported for tests. */
export function razorpaySignature(rawBody: string, secret: string): string {
  return createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
}

/** Operations that make a new record at Razorpay each time they are sent. */
const CREATES = new Set(["subscriptions.create", "plans.create"]);

export class RazorpayAdapter implements BillingProvider {
  readonly name = "razorpay" as const;

  constructor(
    private readonly rt: AdapterRuntime,
    private readonly cfg: RazorpayConfig,
    private readonly fetchImpl: Fetch = fetch,
  ) {}

  async createSubscription(input: { userId: string }, ctx: CallContext): Promise<{ subscriptionId: string; url: string }> {
    if (!this.cfg.planId) throw new VendorError("NEEDS-KEY: RAZORPAY_PLAN_ID (run pnpm billing:create-plan)", VENDOR, "terminal");
    const body = { plan_id: this.cfg.planId, total_count: SUBSCRIPTION_TOTAL_COUNT, quantity: 1, customer_notify: true, notes: { userId: input.userId } };
    const s = await this.request("subscriptions.create", "POST", "/subscriptions", body, RazorpaySubscription, ctx);
    if (!s.short_url) throw new VendorError("Razorpay returned a subscription without a short_url.", VENDOR, "terminal");
    return { subscriptionId: s.id, url: s.short_url };
  }

  async fetchSubscription(subscriptionId: string, ctx: CallContext): Promise<ProviderSubscription> {
    return snapshotFromRazorpay(await this.request("subscriptions.fetch", "GET", `/subscriptions/${encodeURIComponent(subscriptionId)}`, undefined, RazorpaySubscription, ctx));
  }

  async cancelSubscription(subscriptionId: string, opts: { atPeriodEnd: boolean }, ctx: CallContext): Promise<void> {
    await this.request("subscriptions.cancel", "POST", `/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`, { cancel_at_cycle_end: opts.atPeriodEnd }, RazorpaySubscription, ctx);
  }

  async fetchCardNetwork(paymentId: string, ctx: CallContext): Promise<string | null> {
    const p = await this.request("payments.fetch", "GET", `/payments/${encodeURIComponent(paymentId)}`, undefined, Payment, ctx);
    return p.method === "card" ? (p.card?.network ?? null) : null;
  }

  /** Plans for the create-plan script (first 100; the script only needs to find its own). */
  async listPlans(ctx: CallContext): Promise<RazorpayPlan[]> {
    return (await this.request("plans.list", "GET", "/plans?count=100", undefined, PlanList, ctx)).items;
  }

  async createPlan(plan: { name: string; amountMinor: number; currency: string; description: string; notes: Record<string, string> }, ctx: CallContext): Promise<RazorpayPlan> {
    const body = { period: "monthly", interval: 1, item: { name: plan.name, amount: plan.amountMinor, currency: plan.currency, description: plan.description }, notes: plan.notes };
    return this.request("plans.create", "POST", "/plans", body, RazorpayPlan, ctx);
  }

  verifyWebhook(rawBody: string, headers: HeaderSource): VerifiedWebhookEvent {
    if (!this.cfg.webhookSecret) throw new VendorError("NEEDS-KEY: RAZORPAY_WEBHOOK_SECRET", VENDOR, "terminal");
    const given = headers.get("x-razorpay-signature");
    if (!given) throw new VendorError("Missing X-Razorpay-Signature header.", VENDOR, "terminal", 400);
    const expected = Buffer.from(razorpaySignature(rawBody, this.cfg.webhookSecret), "utf8");
    const actual = Buffer.from(given, "utf8");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      throw new VendorError("Webhook signature does not match.", VENDOR, "terminal", 400);
    }
    const id = headers.get("x-razorpay-event-id");
    if (!id) throw new VendorError("Missing x-razorpay-event-id header.", VENDOR, "terminal", 400);
    const event = z
      .object({
        event: z.string(),
        payload: z
          .object({
            subscription: z.object({ entity: z.object({ id: z.string() }) }).optional(),
            payment: z.object({ entity: Payment }).optional(),
          })
          .passthrough(),
      })
      .safeParse(JSON.parse(rawBody));
    if (!event.success) throw new VendorError("Webhook body is not a Razorpay event.", VENDOR, "terminal", 400);
    const pay = event.data.payload.payment?.entity;
    return {
      id,
      type: event.data.event,
      subscriptionId: event.data.payload.subscription?.entity.id ?? null,
      payment: pay ? { id: pay.id, method: pay.method ?? null, cardNetwork: pay.card?.network ?? null } : null,
    };
  }

  private auth(): string {
    if (!this.cfg.keyId || !this.cfg.keySecret) throw new VendorError(`NEEDS-KEY: ${!this.cfg.keyId ? "RAZORPAY_KEY_ID" : "RAZORPAY_KEY_SECRET"}`, VENDOR, "terminal");
    // Hard stop rail: outside production only test-mode keys are accepted (no real charges).
    if (this.cfg.appEnv !== "production" && !this.cfg.keyId.startsWith("rzp_test_")) {
      throw new VendorError("Refusing a live Razorpay key outside production.", VENDOR, "terminal");
    }
    return `Basic ${Buffer.from(`${this.cfg.keyId}:${this.cfg.keySecret}`).toString("base64")}`;
  }

  private request<T>(operation: string, method: "GET" | "POST", path: string, body: unknown, schema: z.ZodType<T>, ctx: CallContext): Promise<T> {
    return callVendor(this.rt, {
      vendor: VENDOR,
      operation,
      // Audit I1: a request that creates a subscription or a plan is sent once. If the answer is lost, repeating it
      // would create a second one. Reads and cancel are safe to repeat and keep the shared retry.
      noRetry: CREATES.has(operation),
      request: { method, path, body: body ?? null }, // no secrets in the fixture key
      ctx,
      requiredKey: { name: "RAZORPAY_KEY_SECRET", value: this.cfg.keySecret },
      live: async () => {
        const res = await this.fetchImpl(`${BASE}${path}`, {
          method,
          headers: { authorization: this.auth(), "content-type": "application/json" },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          // AbortSignal.timeout rejects with a TimeoutError, which classifyError treats as retryable.
          signal: AbortSignal.timeout(this.cfg.timeoutMs ?? RAZORPAY_TIMEOUT_MS),
        });
        const text = await res.text();
        if (!res.ok) {
          // Razorpay errors: { error: { code, description } }. Only the description is kept (no request data).
          let description = text.slice(0, 200);
          try {
            description = (JSON.parse(text) as { error?: { description?: string } }).error?.description ?? description;
          } catch {
            /* not JSON */
          }
          throw new VendorError(`Razorpay ${operation} failed (${res.status}): ${description}`, VENDOR, classifyHttpStatus(res.status), res.status);
        }
        // Billing API calls carry no per-call fee; charges are a share of payments, not logged here.
        return { result: schema.parse(JSON.parse(text)), units: 1, costUsd: 0 };
      },
    });
  }
}
