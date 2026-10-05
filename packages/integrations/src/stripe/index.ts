// Stripe adapter (BUILD_PLAN 0.11). Test mode until Manish activates live mode (hard stop: no real charges).
// Docs (accessed 2026-10-04):
//   Subscription object (current_period_end is on items): https://docs.stripe.com/api/subscriptions/object
//   Subscription webhooks: https://docs.stripe.com/billing/subscriptions/webhooks
// SDK stripe-node 23.0.0, pinned API version 2026-09-30.endive.
import Stripe from "stripe";
import { BILLING_CURRENCY } from "@app/core";
import { NeedsKeyError } from "@app/core/env";
import { VendorError, classifyHttpStatus } from "../base/errors";

export type { Stripe };

export interface StripeConfig {
  secretKey: string | undefined; // NEEDS-KEY: STRIPE_SECRET_KEY
  webhookSecret: string | undefined; // NEEDS-KEY: STRIPE_WEBHOOK_SECRET
  priceId: string | undefined; // NEEDS-KEY: STRIPE_PRICE_ID_MONTHLY
  appEnv: string;
}

/** Normalised subscription state we store (SPEC 7 subscriptions table). */
export interface SubscriptionSnapshot {
  userId: string | null;
  stripeCustomerId: string;
  stripeSubscriptionId: string;
  priceId: string | null;
  status: Stripe.Subscription.Status;
  cancelAtPeriodEnd: boolean;
  currentPeriodEnd: string | null;
}

export function snapshotFromSubscription(sub: Stripe.Subscription): SubscriptionSnapshot {
  const item = sub.items.data[0];
  return {
    userId: (sub.metadata?.userId as string | undefined) ?? null,
    stripeCustomerId: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
    stripeSubscriptionId: sub.id,
    priceId: item?.price.id ?? null,
    status: sub.status,
    cancelAtPeriodEnd: sub.cancel_at_period_end,
    currentPeriodEnd: item?.current_period_end ? new Date(item.current_period_end * 1000).toISOString() : null,
  };
}

export class StripeAdapter {
  private client: Stripe | undefined;
  constructor(private readonly cfg: StripeConfig, injected?: Stripe) {
    this.client = injected;
  }

  private sdk(): Stripe {
    if (!this.cfg.secretKey) throw new NeedsKeyError("STRIPE_SECRET_KEY");
    // Hard stop rail: outside production only test-mode keys are accepted.
    if (this.cfg.appEnv !== "production" && !this.cfg.secretKey.startsWith("sk_test_") && !this.cfg.secretKey.startsWith("rk_test_")) {
      throw new VendorError("Refusing a live Stripe key outside production.", "stripe", "terminal");
    }
    this.client ??= new Stripe(this.cfg.secretKey, { maxNetworkRetries: 2 });
    return this.client;
  }

  async createCheckoutSession(input: {
    userId: string;
    email: string | null;
    customerId: string | null;
    successUrl: string;
    cancelUrl: string;
  }): Promise<{ url: string }> {
    if (!this.cfg.priceId) throw new NeedsKeyError("STRIPE_PRICE_ID_MONTHLY");
    const session = await this.call(() =>
      this.sdk().checkout.sessions.create({
        mode: "subscription",
        line_items: [{ price: this.cfg.priceId!, quantity: 1 }],
        client_reference_id: input.userId,
        ...(input.customerId ? { customer: input.customerId } : input.email ? { customer_email: input.email } : {}),
        subscription_data: { metadata: { userId: input.userId } },
        metadata: { userId: input.userId },
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
        allow_promotion_codes: true,
      }),
    );
    if (!session.url) throw new VendorError("Checkout session has no URL.", "stripe", "terminal");
    if (session.currency && session.currency !== BILLING_CURRENCY) {
      throw new VendorError(`Expected ${BILLING_CURRENCY} pricing (D13).`, "stripe", "terminal");
    }
    return { url: session.url };
  }

  async createPortalSession(customerId: string, returnUrl: string): Promise<{ url: string }> {
    const s = await this.call(() => this.sdk().billingPortal.sessions.create({ customer: customerId, return_url: returnUrl }));
    return { url: s.url };
  }

  async retrieveSubscription(id: string): Promise<Stripe.Subscription> {
    return this.call(() => this.sdk().subscriptions.retrieve(id));
  }

  /** Immediate cancellation (account deletion). Docs: https://docs.stripe.com/api/subscriptions/cancel */
  async cancelSubscription(id: string): Promise<void> {
    await this.call(() => this.sdk().subscriptions.cancel(id));
  }

  /** Verifies the Stripe-Signature header against the raw request body. */
  verifyWebhook(rawBody: string, signature: string | null): Stripe.Event {
    if (!this.cfg.webhookSecret) throw new NeedsKeyError("STRIPE_WEBHOOK_SECRET");
    if (!signature) throw new VendorError("Missing Stripe-Signature header.", "stripe", "terminal", 400);
    // constructEvent is synchronous and needs no API key, only the webhook secret.
    return Stripe.webhooks.constructEvent(rawBody, signature, this.cfg.webhookSecret);
  }

  private async call<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof NeedsKeyError || e instanceof VendorError) throw e;
      const status = (e as { statusCode?: number }).statusCode;
      throw new VendorError(e instanceof Error ? e.message : String(e), "stripe", status ? classifyHttpStatus(status) : "retryable", status);
    }
  }
}
