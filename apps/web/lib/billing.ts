// Billing service (BUILD_PLAN 0.11). Webhooks: verify signature, dedupe in processed_events, sync, return 200.
import type { Db } from "@app/integrations/db";
import { snapshotFromSubscription, type Stripe, type SubscriptionSnapshot } from "@app/integrations/stripe";

const ACTIVE = new Set(["active", "trialing"]);

/** Access gate: no active subscription means no campaign start (SPEC 8, D18). */
export async function hasActiveSubscription(db: Db, userId: string, now = new Date()): Promise<boolean> {
  const { data, error } = await db.from("subscriptions").select("status, current_period_end").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`subscription lookup failed: ${error.message}`);
  if (!data || !ACTIVE.has(data.status)) return false;
  return !data.current_period_end || new Date(data.current_period_end) > now;
}

export interface BillingDeps {
  db: Db;
  retrieveSubscription: (id: string) => Promise<Stripe.Subscription>;
  /** Resumes campaigns waiting for payment (D18). Optional so billing works before Trigger.dev is configured. */
  completeToken?: (tokenId: string, output: unknown) => Promise<void>;
}

const SUBSCRIPTION_EVENTS = new Set([
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
]);

export type WebhookOutcome = "processed" | "duplicate" | "ignored";

export async function handleStripeEvent(deps: BillingDeps, event: Stripe.Event): Promise<WebhookOutcome> {
  // Dedupe first (processed_events unique on source + event_id). Stripe retries deliveries.
  const { error: dupErr } = await deps.db.from("processed_events").insert({ source: "stripe", event_id: event.id });
  if (dupErr) {
    if (dupErr.code === "23505") return "duplicate";
    throw new Error(`processed_events insert failed: ${dupErr.message}`);
  }
  try {
    const subscriptionId = subscriptionIdOf(event);
    if (!subscriptionId) return "ignored";
    // Events can arrive out of order: the current subscription from the API is the source of truth.
    const sub = await deps.retrieveSubscription(subscriptionId);
    const userId = userIdOf(event) ?? (sub.metadata?.userId as string | undefined) ?? null;
    const snap = { ...snapshotFromSubscription(sub), userId };
    await upsertSubscription(deps.db, snap);
    if (ACTIVE.has(snap.status) && deps.completeToken) await resumeUnpaidCampaigns(deps.db, deps.completeToken, snap);
    return "processed";
  } catch (e) {
    // Let Stripe retry: remove the dedupe marker so the retry is processed.
    await deps.db.from("processed_events").delete().eq("source", "stripe").eq("event_id", event.id);
    throw e;
  }
}

function subscriptionIdOf(event: Stripe.Event): string | null {
  const obj = event.data.object as unknown as Record<string, unknown>;
  if (SUBSCRIPTION_EVENTS.has(event.type)) return obj.id as string;
  if (event.type === "checkout.session.completed") {
    const s = obj.subscription;
    return typeof s === "string" ? s : ((s as { id?: string } | null)?.id ?? null);
  }
  if (event.type === "invoice.paid" || event.type === "invoice.payment_failed") {
    // API 2025-03-31.basil and later: invoice.parent.subscription_details.subscription
    const parent = obj.parent as { subscription_details?: { subscription?: string | { id: string } } } | null;
    const s = parent?.subscription_details?.subscription;
    return typeof s === "string" ? s : (s?.id ?? null);
  }
  return null;
}

function userIdOf(event: Stripe.Event): string | null {
  if (event.type !== "checkout.session.completed") return null;
  const obj = event.data.object as unknown as { client_reference_id?: string | null; metadata?: Record<string, string> | null };
  return obj.client_reference_id ?? obj.metadata?.userId ?? null;
}

async function upsertSubscription(db: Db, s: SubscriptionSnapshot): Promise<void> {
  let userId = s.userId;
  if (!userId) {
    const { data } = await db.from("subscriptions").select("user_id").eq("stripe_customer_id", s.stripeCustomerId).maybeSingle();
    userId = data?.user_id ?? null;
  }
  if (!userId) throw new Error(`cannot map Stripe subscription ${s.stripeSubscriptionId} to a user`);
  const { error } = await db.from("subscriptions").upsert(
    {
      user_id: userId,
      stripe_customer_id: s.stripeCustomerId,
      stripe_subscription_id: s.stripeSubscriptionId,
      price_id: s.priceId,
      status: s.status,
      cancel_at_period_end: s.cancelAtPeriodEnd,
      current_period_end: s.currentPeriodEnd,
    },
    { onConflict: "user_id" },
  );
  if (error) throw new Error(`subscription upsert failed: ${error.message}`);
}

async function resumeUnpaidCampaigns(db: Db, completeToken: NonNullable<BillingDeps["completeToken"]>, s: SubscriptionSnapshot): Promise<void> {
  let userId = s.userId;
  if (!userId) {
    const { data } = await db.from("subscriptions").select("user_id").eq("stripe_subscription_id", s.stripeSubscriptionId).maybeSingle();
    userId = data?.user_id ?? null;
  }
  if (!userId) return;
  const { data } = await db.from("campaigns").select("id, payment_token_id").eq("user_id", userId).eq("paused_reason", "no_subscription").not("payment_token_id", "is", null);
  for (const c of data ?? []) await completeToken(c.payment_token_id!, { paid: true, subscription: s.stripeSubscriptionId });
}
