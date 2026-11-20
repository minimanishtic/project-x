// Razorpay webhook processing (D122, D126, D127, D129). Runs in the Trigger.dev task `razorpay-event` (and the local
// worker), not in the webhook request: the route only verifies the signature and starts the task.
import { grantsAccess, idempotencyKey } from "@app/core";
import type { Db } from "../db";
import { isAmex } from "../razorpay";
import type { BillingProvider, ProviderSubscription, VerifiedWebhookEvent } from "./index";
import { must } from "../db/must";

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
 * Stores what Razorpay says about a subscription on the user's row and resumes campaigns waiting for payment. Safe to
 * run any number of times: it writes the state Razorpay reports now. Used by the webhook, by checkout (audit W1) and
 * by the daily check (audit I5). Returns "ignored" when the subscription is not the user's current one and taking it
 * would remove access the user has now.
 */
export async function storeRazorpaySubscription(deps: RazorpayBillingDeps, sub: ProviderSubscription): Promise<{ outcome: "stored" | "ignored"; userId: string; before: string | null }> {
  const userId = await razorpayOwner(deps.db, sub);
  const existing = must(await deps.db.from("subscriptions").select("provider, razorpay_subscription_id, cancel_at_period_end, provider_status").eq("user_id", userId).maybeSingle(), "subscriptions read");
  // A late event about a different (older or abandoned) subscription must not take away access the user has now.
  const other = existing && (existing.provider !== "razorpay" || existing.razorpay_subscription_id !== sub.subscriptionId);
  if (other && sub.status !== "active" && (await hasActiveSubscription(deps.db, userId))) return { outcome: "ignored", userId, before: existing?.provider_status ?? null };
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
  return { outcome: "stored", userId, before: other ? null : (existing?.provider_status ?? null) };
}

/**
 * Webhook after the signature check: skip an event already processed (razorpay:{event_id} in processed_events),
 * re-fetch the subscription from Razorpay (events can arrive out of order or twice), store it, resume campaigns
 * waiting for payment, and only then mark the event processed (audit I5). The marker used to be written first and
 * removed on failure, so a run killed midway left it behind and Razorpay's resend was dropped as a duplicate. The work
 * is safe to repeat, so two deliveries racing each other both store the same state.
 */
export async function handleRazorpayEvent(deps: RazorpayBillingDeps, event: VerifiedWebhookEvent): Promise<RazorpayOutcome> {
  const key = idempotencyKey.razorpay(event.id);
  const seen = await deps.db.from("processed_events").select("event_id").eq("source", "razorpay").eq("event_id", key).maybeSingle();
  if (seen.error) throw new Error(`processed_events read failed: ${seen.error.message}`);
  if (seen.data) return "duplicate";
  let outcome: RazorpayOutcome = "ignored";
  if (event.type.startsWith("subscription.") && event.subscriptionId) {
    const sub = await deps.provider.fetchSubscription(event.subscriptionId, ctxFor(null, "billing-webhook"));
    const stored = await storeRazorpaySubscription(deps, sub);
    if (stored.outcome === "stored") {
      await flagAmex(deps, stored.userId, sub.subscriptionId, event);
      outcome = "processed";
    }
  }
  const { error } = await deps.db.from("processed_events").insert({ source: "razorpay", event_id: key });
  if (error && error.code !== "23505") throw new Error(`processed_events insert failed: ${error.message}`);
  return outcome;
}

export interface ReconcileResult {
  checked: number;
  changed: { userId: string; subscriptionId: string; from: string | null; to: string }[];
  failed: { userId: string; subscriptionId: string; error: string }[];
}

/**
 * Daily check (audit I5): every Razorpay subscription we hold that has not ended is read again from Razorpay, and a
 * row that differs is brought in line, with an audit row saying what changed. Catches an event that never arrived.
 * One subscription that cannot be read is reported and the rest are still checked.
 */
export async function reconcileRazorpaySubscriptions(deps: RazorpayBillingDeps, opts: { onlyUserIds?: string[] } = {}): Promise<ReconcileResult> {
  const result: ReconcileResult = { checked: 0, changed: [], failed: [] };
  const PAGE = 500;
  for (let from = 0; ; from += PAGE) {
    let q = deps.db.from("subscriptions").select("user_id, razorpay_subscription_id, provider_status, status, current_period_end").eq("provider", "razorpay").not("razorpay_subscription_id", "is", null).neq("status", "canceled");
    if (opts.onlyUserIds) q = q.in("user_id", opts.onlyUserIds);
    const { data, error } = await q.order("user_id").range(from, from + PAGE - 1);
    if (error) throw new Error(`subscriptions read failed: ${error.message}`);
    for (const row of data ?? []) {
      const subscriptionId = row.razorpay_subscription_id!;
      result.checked++;
      try {
        const sub = await deps.provider.fetchSubscription(subscriptionId, ctxFor(row.user_id, "billing-reconcile"));
        if (sub.providerStatus === row.provider_status && sub.status === row.status && sameInstant(sub.currentPeriodEnd, row.current_period_end)) continue;
        const stored = await storeRazorpaySubscription(deps, sub);
        if (stored.outcome !== "stored") continue;
        const change = { userId: row.user_id, subscriptionId, from: row.provider_status, to: sub.providerStatus };
        result.changed.push(change);
        const audit = await deps.db.from("audit_log").insert({ subject_user_id: row.user_id, action: "subscription.reconciled", entity: "subscriptions", entity_id: row.user_id, after_json: { subscription: subscriptionId, from: change.from, to: change.to, period_end: sub.currentPeriodEnd } });
        if (audit.error) throw new Error(`audit insert failed: ${audit.error.message}`);
      } catch (e) {
        result.failed.push({ userId: row.user_id, subscriptionId, error: e instanceof Error ? e.message.slice(0, 200) : String(e) });
      }
    }
    if ((data ?? []).length < PAGE) break;
  }
  return result;
}

function sameInstant(a: string | null, b: string | null): boolean {
  return a === b || (!!a && !!b && Date.parse(a) === Date.parse(b));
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
  const before = must(await deps.db.from("subscriptions").select("needs_manual_renewal").eq("user_id", userId).maybeSingle(), "subscriptions read");
  must(await deps.db.from("subscriptions").update({ card_network: network, ...(amex ? { needs_manual_renewal: true } : {}) }).eq("user_id", userId), "subscriptions update");
  if (amex && !before?.needs_manual_renewal) {
    must(await deps.db.from("audit_log").insert({ subject_user_id: userId, action: "subscription.amex_manual_renewal", entity: "subscriptions", entity_id: userId, after_json: { subscription: subscriptionId, payment: p.id } }), "audit_log insert");
  }
}

async function razorpayOwner(db: Db, sub: ProviderSubscription): Promise<string> {
  const data = must(await db.from("subscriptions").select("user_id").eq("razorpay_subscription_id", sub.subscriptionId).maybeSingle(), "subscriptions read");
  const userId = data?.user_id ?? sub.userId;
  if (!userId) throw new Error(`cannot map Razorpay subscription ${sub.subscriptionId} to a user`);
  return userId;
}

export async function resumeWaitingCampaigns(db: Db, completeToken: NonNullable<RazorpayBillingDeps["completeToken"]>, userId: string, output: unknown): Promise<void> {
  const data = must(await db.from("campaigns").select("payment_token_id").eq("user_id", userId).eq("paused_reason", "no_subscription").not("payment_token_id", "is", null), "campaigns read");
  for (const c of data ?? []) await completeToken(c.payment_token_id!, output);
}
