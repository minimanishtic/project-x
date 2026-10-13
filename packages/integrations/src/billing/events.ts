// Razorpay webhook processing (D122, D126, D127, D129). Runs in the Trigger.dev task `razorpay-event` (and the local
// worker), not in the webhook request: the route only verifies the signature and starts the task.
import { grantsAccess, idempotencyKey } from "@app/core";
import type { Db } from "../db";
import { isAmex } from "../razorpay";
import type { BillingProvider, ProviderSubscription, VerifiedWebhookEvent } from "./index";

export type RazorpayOutcome = "processed" | "duplicate" | "ignored";

/** Access gate: no access means no campaign start (SPEC 8, D18). Razorpay `pending` keeps access (D126). */
export async function hasActiveSubscription(db: Db, userId: string, now = new Date()): Promise<boolean> {
  const { data, error } = await db.from("subscriptions").select("provider, status, provider_status, current_period_end").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`subscription lookup failed: ${error.message}`);
  return grantsAccess(data, now);
}

export interface RazorpayBillingDeps {
  db: Db;
  provider: BillingProvider;
  completeToken?: (tokenId: string, output: unknown) => Promise<void>;
}

export const ctxFor = (userId: string | null, step: string) => ({ userId, campaignId: null, step });

/**
 * Webhook after the signature check: dedupe on razorpay:{event_id} (processed_events), re-fetch the subscription from
 * Razorpay (events can arrive out of order or twice), store it, and resume campaigns waiting for payment.
 */
export async function handleRazorpayEvent(deps: RazorpayBillingDeps, event: VerifiedWebhookEvent): Promise<RazorpayOutcome> {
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
    await flagAmex(deps, userId, sub.subscriptionId, event);
    return "processed";
  } catch (e) {
    // Let Razorpay retry: remove the dedupe marker so the retry is processed.
    await deps.db.from("processed_events").delete().eq("source", "razorpay").eq("event_id", key);
    throw e;
  }
}

/**
 * Amex cannot renew automatically on an Indian merchant account (Razorpay support, 2026-10-12; Q39), and Checkout
 * cannot hide Amex for subscriptions. A card payment on Amex flags the account for manual 30-day renewal (D123).
 */
async function flagAmex(deps: RazorpayBillingDeps, userId: string, subscriptionId: string, event: VerifiedWebhookEvent): Promise<void> {
  const p = event.payment;
  if (!p || p.method !== "card") return;
  const network = p.cardNetwork ?? (await deps.provider.fetchCardNetwork(p.id, ctxFor(userId, "billing-webhook")));
  if (!network) return;
  const amex = isAmex(network);
  const { data: before } = await deps.db.from("subscriptions").select("needs_manual_renewal").eq("user_id", userId).maybeSingle();
  await deps.db.from("subscriptions").update({ card_network: network, ...(amex ? { needs_manual_renewal: true } : {}) }).eq("user_id", userId);
  if (amex && !before?.needs_manual_renewal) {
    await deps.db.from("audit_log").insert({ subject_user_id: userId, action: "subscription.amex_manual_renewal", entity: "subscriptions", entity_id: userId, after_json: { subscription: subscriptionId, payment: p.id } });
  }
}

async function razorpayOwner(db: Db, sub: ProviderSubscription): Promise<string> {
  const { data } = await db.from("subscriptions").select("user_id").eq("razorpay_subscription_id", sub.subscriptionId).maybeSingle();
  const userId = data?.user_id ?? sub.userId;
  if (!userId) throw new Error(`cannot map Razorpay subscription ${sub.subscriptionId} to a user`);
  return userId;
}

export async function resumeWaitingCampaigns(db: Db, completeToken: NonNullable<RazorpayBillingDeps["completeToken"]>, userId: string, output: unknown): Promise<void> {
  const { data } = await db.from("campaigns").select("payment_token_id").eq("user_id", userId).eq("paused_reason", "no_subscription").not("payment_token_id", "is", null);
  for (const c of data ?? []) await completeToken(c.payment_token_id!, output);
}
