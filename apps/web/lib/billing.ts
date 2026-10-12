// Billing service (BUILD_PLAN 0.11; Razorpay S.3, D122). Webhooks: verify signature, dedupe in processed_events, sync, return 200.
import type { Db } from "@app/integrations/db";
import { snapshotFromSubscription, type Stripe, type SubscriptionSnapshot } from "@app/integrations/stripe";
import { idempotencyKey } from "@app/core";
import type { BillingProvider, ProviderSubscription, VerifiedWebhookEvent } from "@app/integrations/billing";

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

// ---------------------------------------------------------------------------------------------------------------
// Razorpay (BUILD_PLAN S.3, D98, D122). The app talks to it through the BillingProvider interface.

export interface RazorpayBillingDeps {
  db: Db;
  provider: BillingProvider;
  completeToken?: (tokenId: string, output: unknown) => Promise<void>;
}

const ctxFor = (userId: string | null, step: string) => ({ userId, campaignId: null, step });

/**
 * Checkout: reuse a subscription still awaiting authorisation, otherwise create one on the $99/month plan.
 * Refuses when the user already has access, so a double click never starts a second paid subscription.
 */
export async function startRazorpayCheckout(deps: RazorpayBillingDeps, userId: string): Promise<{ url: string } | { error: string; status: 409 }> {
  if (await hasActiveSubscription(deps.db, userId)) return { error: "Your subscription is already active.", status: 409 };
  const { data: row } = await deps.db.from("subscriptions").select("provider, razorpay_subscription_id").eq("user_id", userId).maybeSingle();
  if (row?.provider === "razorpay" && row.razorpay_subscription_id) {
    const current = await deps.provider.fetchSubscription(row.razorpay_subscription_id, ctxFor(userId, "billing-checkout"));
    if (current.checkoutUrl) return { url: current.checkoutUrl };
  }
  const created = await deps.provider.createSubscription({ userId }, ctxFor(userId, "billing-checkout"));
  const { error } = await deps.db.from("subscriptions").upsert(
    { user_id: userId, provider: "razorpay", razorpay_subscription_id: created.subscriptionId, provider_status: "created", status: "incomplete", cancel_at_period_end: false, current_period_end: null },
    { onConflict: "user_id" },
  );
  if (error) throw new Error(`subscription insert failed: ${error.message}`);
  return { url: created.url };
}

/**
 * Webhook after the signature check: dedupe on razorpay:{event_id} (processed_events), re-fetch the subscription from
 * Razorpay (events can arrive out of order or twice), store it, and resume campaigns waiting for payment.
 */
export async function handleRazorpayEvent(deps: RazorpayBillingDeps, event: VerifiedWebhookEvent): Promise<WebhookOutcome> {
  const key = idempotencyKey.razorpay(event.id);
  const { error: dupErr } = await deps.db.from("processed_events").insert({ source: "razorpay", event_id: key });
  if (dupErr) {
    if (dupErr.code === "23505") return "duplicate";
    throw new Error(`processed_events insert failed: ${dupErr.message}`);
  }
  try {
    if (!event.type.startsWith("subscription.") || !event.subscriptionId) return "ignored";
    const sub = await deps.provider.fetchSubscription(event.subscriptionId, ctxFor(null, "billing-webhook"));
    const userId = await razorpayOwner(deps.db, sub);
    const { data: existing } = await deps.db.from("subscriptions").select("provider, razorpay_subscription_id, cancel_at_period_end").eq("user_id", userId).maybeSingle();
    // A late event about a different (older or abandoned) subscription must not take away access the user has now.
    const other = existing && (existing.provider !== "razorpay" || existing.razorpay_subscription_id !== sub.subscriptionId);
    if (other && sub.status !== "active" && (await hasActiveSubscription(deps.db, userId))) return "ignored";
    const { error } = await deps.db.from("subscriptions").upsert(
      {
        user_id: userId,
        provider: "razorpay",
        razorpay_subscription_id: sub.subscriptionId,
        razorpay_customer_id: sub.customerId,
        price_id: sub.planId,
        status: sub.status,
        provider_status: sub.providerStatus,
        current_period_end: sub.currentPeriodEnd,
        // Razorpay shows no cancel-at-cycle-end flag; keep ours until the subscription actually ends.
        cancel_at_period_end: sub.status === "active" ? (existing?.cancel_at_period_end ?? false) : false,
      },
      { onConflict: "user_id" },
    );
    if (error) throw new Error(`subscription upsert failed: ${error.message}`);
    if (sub.status === "active" && deps.completeToken) await resumeWaitingCampaigns(deps.db, deps.completeToken, userId, { paid: true, subscription: sub.subscriptionId });
    return "processed";
  } catch (e) {
    // Let Razorpay retry: remove the dedupe marker so the retry is processed.
    await deps.db.from("processed_events").delete().eq("source", "razorpay").eq("event_id", key);
    throw e;
  }
}

async function razorpayOwner(db: Db, sub: ProviderSubscription): Promise<string> {
  const { data } = await db.from("subscriptions").select("user_id").eq("razorpay_subscription_id", sub.subscriptionId).maybeSingle();
  const userId = data?.user_id ?? sub.userId;
  if (!userId) throw new Error(`cannot map Razorpay subscription ${sub.subscriptionId} to a user`);
  return userId;
}

/** Cancel at the end of the paid period (the user keeps access until then). */
export async function cancelRazorpayAtPeriodEnd(deps: RazorpayBillingDeps, userId: string): Promise<{ ok: true } | { error: string; status: 404 | 409 }> {
  const { data: row } = await deps.db.from("subscriptions").select("provider, razorpay_subscription_id, status, cancel_at_period_end").eq("user_id", userId).maybeSingle();
  if (row?.provider !== "razorpay" || !row.razorpay_subscription_id) return { error: "No Razorpay subscription to cancel.", status: 404 };
  if (row.status !== "active") return { error: "This subscription is not active.", status: 409 };
  if (row.cancel_at_period_end) return { ok: true };
  await deps.provider.cancelSubscription(row.razorpay_subscription_id, { atPeriodEnd: true }, ctxFor(userId, "billing-cancel"));
  await deps.db.from("subscriptions").update({ cancel_at_period_end: true }).eq("user_id", userId);
  return { ok: true };
}

/**
 * Manual activation by an admin for concierge users (no charge, D122). Grants access for `days`; renew by activating
 * again. Refused for non-concierge users and while a paid subscription is active.
 */
export async function adminActivateSubscription(
  deps: { db: Db; completeToken?: RazorpayBillingDeps["completeToken"] },
  adminId: string,
  userId: string,
  days = 30,
  now = new Date(),
): Promise<{ ok: true; until: string } | { error: string }> {
  const { data: profile } = await deps.db.from("profiles").select("concierge").eq("user_id", userId).maybeSingle();
  if (!profile) return { error: "User not found." };
  if (!profile.concierge) return { error: "Manual activation is only for concierge users." };
  const { data: before } = await deps.db.from("subscriptions").select("provider, status, current_period_end").eq("user_id", userId).maybeSingle();
  if (before && before.provider !== "manual" && (await hasActiveSubscription(deps.db, userId, now))) return { error: "This user already has an active paid subscription." };
  const until = new Date(now.getTime() + days * 86_400_000).toISOString();
  const { error } = await deps.db.from("subscriptions").upsert(
    { user_id: userId, provider: "manual", status: "active", provider_status: "manual", current_period_end: until, cancel_at_period_end: false, price_id: null },
    { onConflict: "user_id" },
  );
  if (error) throw new Error(`manual activation failed: ${error.message}`);
  await deps.db.from("audit_log").insert({ actor_id: adminId, subject_user_id: userId, action: "subscription.manual_activated", entity: "subscriptions", entity_id: userId, before_json: (before ?? null) as never, after_json: { until, days } });
  if (deps.completeToken) await resumeWaitingCampaigns(deps.db, deps.completeToken, userId, { paid: true, manual: true });
  return { ok: true, until };
}

/** Ends a manual activation now (admin). Paid subscriptions are not touched. */
export async function adminDeactivateManual(db: Db, adminId: string, userId: string, now = new Date()): Promise<{ ok: true } | { error: string }> {
  const { data: before } = await db.from("subscriptions").select("provider, status, current_period_end").eq("user_id", userId).maybeSingle();
  if (before?.provider !== "manual") return { error: "No manual activation to end." };
  await db.from("subscriptions").update({ status: "canceled", current_period_end: now.toISOString() }).eq("user_id", userId);
  await db.from("audit_log").insert({ actor_id: adminId, subject_user_id: userId, action: "subscription.manual_deactivated", entity: "subscriptions", entity_id: userId, before_json: before as never });
  return { ok: true };
}

async function resumeWaitingCampaigns(db: Db, completeToken: NonNullable<RazorpayBillingDeps["completeToken"]>, userId: string, output: unknown): Promise<void> {
  const { data } = await db.from("campaigns").select("payment_token_id").eq("user_id", userId).eq("paused_reason", "no_subscription").not("payment_token_id", "is", null);
  for (const c of data ?? []) await completeToken(c.payment_token_id!, output);
}
