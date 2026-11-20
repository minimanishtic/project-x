// Billing service (BUILD_PLAN 0.11; Razorpay S.3, D122). Webhooks: verify signature, dedupe in processed_events, sync, return 200.
import type { Db } from "@app/integrations/db";
import { snapshotFromSubscription, type Stripe, type SubscriptionSnapshot } from "@app/integrations/stripe";
import type { HeaderSource, VerifiedWebhookEvent } from "@app/integrations/billing";
import { ctxFor, hasActiveSubscription, resumeWaitingCampaigns, storeRazorpaySubscription, type RazorpayBillingDeps } from "@app/integrations/billing/events";
import { must, soft } from "@app/integrations/db";

// Razorpay webhook processing lives in @app/integrations/billing/events (shared with the Trigger.dev task, D129).
export { handleRazorpayEvent, hasActiveSubscription, type RazorpayBillingDeps, type RazorpayOutcome } from "@app/integrations/billing/events";

const ACTIVE = new Set(["active", "trialing"]);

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
    soft(await deps.db.from("processed_events").delete().eq("source", "stripe").eq("event_id", event.id), "processed_events delete");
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
    const data = must(await db.from("subscriptions").select("user_id").eq("stripe_customer_id", s.stripeCustomerId).maybeSingle(), "subscriptions read");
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
    const data = must(await db.from("subscriptions").select("user_id").eq("stripe_subscription_id", s.stripeSubscriptionId).maybeSingle(), "subscriptions read");
    userId = data?.user_id ?? null;
  }
  if (!userId) return;
  const data = must(await db.from("campaigns").select("id, payment_token_id").eq("user_id", userId).eq("paused_reason", "no_subscription").not("payment_token_id", "is", null), "campaigns read");
  for (const c of data ?? []) await completeToken(c.payment_token_id!, { paid: true, subscription: s.stripeSubscriptionId });
}

// ---------------------------------------------------------------------------------------------------------------
// Razorpay (BUILD_PLAN S.3, D98, D122). The app talks to it through the BillingProvider interface.

/** Razorpay statuses after which a subscription can never charge again, so a new one may be started. */
const ENDED = new Set(["cancelled", "completed", "expired"]);

/**
 * Checkout: reuse a subscription still awaiting authorisation, otherwise create one on the $99/month plan.
 * Never starts a second paid subscription (audit W1). When the user already has access it refuses. When Razorpay
 * shows the existing subscription as authorised or active although our row does not (the user paid and the webhook
 * has not landed, or was lost), it stores what Razorpay says and answers "confirming" instead of creating another.
 * A subscription with a payment problem (halted, paused) must be cancelled first. Only an ended one is replaced.
 */
export async function startRazorpayCheckout(deps: RazorpayBillingDeps, userId: string): Promise<{ url: string } | { confirming: true; active: boolean } | { error: string; status: 409 }> {
  if (await hasActiveSubscription(deps.db, userId)) return { error: "Your subscription is already active.", status: 409 };
  const row = must(await deps.db.from("subscriptions").select("provider, razorpay_subscription_id").eq("user_id", userId).maybeSingle(), "subscriptions read");
  if (row?.provider === "razorpay" && row.razorpay_subscription_id) {
    const current = await deps.provider.fetchSubscription(row.razorpay_subscription_id, ctxFor(userId, "billing-checkout"));
    if (current.checkoutUrl) return { url: current.checkoutUrl };
    // "created" with no payment link cannot be reused or paid; like an ended one, it is replaced.
    if (!ENDED.has(current.providerStatus) && current.providerStatus !== "created") {
      await storeRazorpaySubscription(deps, current);
      const active = await hasActiveSubscription(deps.db, userId);
      if (active || current.providerStatus === "authenticated") return { confirming: true, active };
      return { error: "Your subscription has a payment problem. Cancel it in settings before you start a new one.", status: 409 };
    }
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
 * Cancel. Active: at the end of the paid period (the user keeps access until then). A failed renewal that Razorpay is
 * still retrying (past_due, unpaid) or a paused subscription: immediately, so no later retry can charge the card;
 * the user has no access then anyway (D125). Ended subscriptions have nothing to cancel.
 */
export async function cancelRazorpayAtPeriodEnd(deps: RazorpayBillingDeps, userId: string): Promise<{ ok: true; immediate: boolean } | { error: string; status: 404 | 409 }> {
  const row = must(await deps.db.from("subscriptions").select("provider, razorpay_subscription_id, status, cancel_at_period_end").eq("user_id", userId).maybeSingle(), "subscriptions read");
  if (row?.provider !== "razorpay" || !row.razorpay_subscription_id) return { error: "No Razorpay subscription to cancel.", status: 404 };
  if (row.status === "active") {
    if (row.cancel_at_period_end) return { ok: true, immediate: false };
    await deps.provider.cancelSubscription(row.razorpay_subscription_id, { atPeriodEnd: true }, ctxFor(userId, "billing-cancel"));
    must(await deps.db.from("subscriptions").update({ cancel_at_period_end: true }).eq("user_id", userId), "subscriptions update");
    return { ok: true, immediate: false };
  }
  if (["past_due", "unpaid", "paused"].includes(row.status)) {
    await deps.provider.cancelSubscription(row.razorpay_subscription_id, { atPeriodEnd: false }, ctxFor(userId, "billing-cancel"));
    // The subscription.cancelled webhook confirms it; set it now so the page reflects the cancel at once.
    must(await deps.db.from("subscriptions").update({ status: "canceled", provider_status: "cancelled", cancel_at_period_end: false }).eq("user_id", userId), "subscriptions update");
    return { ok: true, immediate: true };
  }
  return { error: "This subscription has already ended.", status: 409 };
}

/**
 * Manual activation by an admin (no charge): for any user, e.g. beta volunteers or a failed payment (D122, widened by
 * D146: no longer tied to concierge review), and for accounts flagged for manual renewal because they pay with Amex (D123). Grants `days` of access from now, or from the end of a paid period still running
 * for a flagged account; renew by activating again. Otherwise refused while a paid subscription is active.
 */
export async function adminActivateSubscription(
  deps: { db: Db; completeToken?: RazorpayBillingDeps["completeToken"] },
  adminId: string,
  userId: string,
  days = 30,
  now = new Date(),
): Promise<{ ok: true; until: string } | { error: string }> {
  const profile = must(await deps.db.from("profiles").select("user_id").eq("user_id", userId).maybeSingle(), "profiles read");
  if (!profile) return { error: "User not found." };
  const before = must(await deps.db.from("subscriptions").select("provider, status, current_period_end, needs_manual_renewal").eq("user_id", userId).maybeSingle(), "subscriptions read");
  const flagged = !!before?.needs_manual_renewal;
  const paidActive = !!before && before.provider !== "manual" && (await hasActiveSubscription(deps.db, userId, now));
  if (paidActive && !flagged) return { error: "This user already has an active paid subscription." };
  const from = paidActive && before?.current_period_end && new Date(before.current_period_end) > now ? new Date(before.current_period_end) : now;
  const until = new Date(from.getTime() + days * 86_400_000).toISOString();
  const { error } = await deps.db.from("subscriptions").upsert(
    { user_id: userId, provider: "manual", status: "active", provider_status: "manual", current_period_end: until, cancel_at_period_end: false, price_id: null },
    { onConflict: "user_id" },
  );
  if (error) throw new Error(`manual activation failed: ${error.message}`);
  must(await deps.db.from("audit_log").insert({ actor_id: adminId, subject_user_id: userId, action: "subscription.manual_activated", entity: "subscriptions", entity_id: userId, before_json: (before ?? null) as never, after_json: { until, days, reason: flagged ? "amex_manual_renewal" : "admin_grant" } }), "audit_log insert");
  if (deps.completeToken) await resumeWaitingCampaigns(deps.db, deps.completeToken, userId, { paid: true, manual: true });
  return { ok: true, until };
}

/** Ends a manual activation now (admin). Paid subscriptions are not touched. */
export async function adminDeactivateManual(db: Db, adminId: string, userId: string, now = new Date()): Promise<{ ok: true } | { error: string }> {
  const before = must(await db.from("subscriptions").select("provider, status, current_period_end").eq("user_id", userId).maybeSingle(), "subscriptions read");
  if (before?.provider !== "manual") return { error: "No manual activation to end." };
  must(await db.from("subscriptions").update({ status: "canceled", current_period_end: now.toISOString() }).eq("user_id", userId), "subscriptions update");
  must(await db.from("audit_log").insert({ actor_id: adminId, subject_user_id: userId, action: "subscription.manual_deactivated", entity: "subscriptions", entity_id: userId, before_json: before as never }), "audit_log insert");
  return { ok: true };
}

/**
 * Razorpay webhook request (D129): verify the signature over the raw body, start the processing run, reply. No database
 * or Razorpay call happens in the request, so the reply stays well inside Razorpay's 5-second timeout. A failed start
 * returns 500 and Razorpay resends; the run's idempotency key razorpay:{event_id} stops a resend from starting a
 * second run. Docs: https://razorpay.com/docs/webhooks/validate-test/, https://razorpay.com/docs/webhooks/faqs.md
 */
export async function acceptRazorpayWebhook(
  raw: string,
  headers: HeaderSource,
  deps: { verify: (raw: string, headers: HeaderSource) => VerifiedWebhookEvent; start: (event: VerifiedWebhookEvent) => Promise<string>; report?: (e: unknown) => void },
): Promise<{ status: 200 | 400 | 500; body: Record<string, unknown>; event?: VerifiedWebhookEvent }> {
  let event: VerifiedWebhookEvent;
  try {
    event = deps.verify(raw, headers);
  } catch {
    return { status: 400, body: { error: "Invalid signature." } };
  }
  try {
    const run = await deps.start(event);
    return { status: 200, body: { received: true, run }, event };
  } catch (e) {
    // Audit O8: a payment event whose processing could not be started is reported, not only answered with a 500.
    deps.report?.(e);
    return { status: 500, body: { error: "Could not start processing; Razorpay will retry." }, event };
  }
}
