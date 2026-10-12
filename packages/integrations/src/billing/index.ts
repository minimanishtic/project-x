// Billing provider interface (BUILD_PLAN S.3, D98, D122). Razorpay implements it; the Stripe adapter stays in the
// repo, unused, with its own shape. The app talks to billing only through this interface.
import type { CallContext } from "../base/call";

/** Access status we store in subscriptions.status (the table's check constraint). Access = active or trialing. */
export type AccessStatus = "incomplete" | "incomplete_expired" | "trialing" | "active" | "past_due" | "canceled" | "unpaid" | "paused";

export interface ProviderSubscription {
  provider: "razorpay";
  subscriptionId: string;
  customerId: string | null;
  planId: string | null;
  /** Mapped access status. */
  status: AccessStatus;
  /** The provider's own status string, stored for support and audit. */
  providerStatus: string;
  /** End of the current paid period (ISO), or null before the first charge. */
  currentPeriodEnd: string | null;
  /** From the subscription's notes, set when we created it. */
  userId: string | null;
  /** Where the customer authorises the subscription (null once it is no longer awaiting authorisation). */
  checkoutUrl: string | null;
}

export interface VerifiedWebhookEvent {
  /** Unique per event (duplicates share it); the idempotency key is built from it. */
  id: string;
  type: string;
  /** Subscription the event is about, if any. */
  subscriptionId: string | null;
  /** The payment in the event, if one was attempted (subscription.activated / .charged carry it). */
  payment: { id: string; method: string | null; cardNetwork: string | null } | null;
}

export interface HeaderSource {
  get(name: string): string | null;
}

export interface BillingProvider {
  readonly name: "razorpay";
  /** Creates a subscription on the configured plan and returns the URL where the customer authorises it. */
  createSubscription(input: { userId: string }, ctx: CallContext): Promise<{ subscriptionId: string; url: string }>;
  /** Current state from the provider: the source of truth, since webhooks can arrive out of order. */
  fetchSubscription(subscriptionId: string, ctx: CallContext): Promise<ProviderSubscription>;
  /** atPeriodEnd: keep access until the paid period ends; otherwise stop immediately (account deletion). */
  cancelSubscription(subscriptionId: string, opts: { atPeriodEnd: boolean }, ctx: CallContext): Promise<void>;
  /** Card network of a card payment ('Visa', 'MasterCard', 'American Express', ...), or null for other methods. */
  fetchCardNetwork(paymentId: string, ctx: CallContext): Promise<string | null>;
  /** Verifies the signature over the raw body. Throws on a missing or wrong signature. */
  verifyWebhook(rawBody: string, headers: HeaderSource): VerifiedWebhookEvent;
}
