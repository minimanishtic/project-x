// Razorpay end-to-end check in TEST MODE against the LOCAL database (BUILD_PLAN S.3, D122).
//   pnpm billing:e2e start    create (or reuse) a local test user and a subscription; prints the checkout link
//   pnpm billing:e2e status   Razorpay's view and our stored row, side by side
//   pnpm billing:e2e cancel   cancel at the end of the period, as the settings button does
//   pnpm billing:e2e abandon  cancel the current test subscription immediately (stuck checkouts)
// Razorpay responses are recorded to fixtures/razorpay/ (FIXTURE_MODE=record for this script only).
// Refuses live keys and any non-local database. Never prints key values.
import { serverEnv } from "@app/core/env";
import { FixtureStore, MemoryLedger } from "@app/integrations/base";
import { createServiceClient } from "@app/integrations/db";
import { RazorpayAdapter } from "@app/integrations/razorpay";
import { cancelRazorpayAtPeriodEnd, startRazorpayCheckout } from "../apps/web/lib/billing";

const EMAIL = "razorpay-e2e@test.local";
const ctx = { userId: null, campaignId: null, step: "billing-e2e" };

async function main() {
  const env = serverEnv();
  if (!env.RAZORPAY_KEY_ID?.startsWith("rzp_test_")) throw new Error("Refusing: test-mode keys only (rzp_test_).");
  if (env.APP_ENV !== "local" || !/^http:\/\/(127\.0\.0\.1|localhost)/.test(env.NEXT_PUBLIC_SUPABASE_URL ?? "")) throw new Error("Refusing: local database only.");
  const db = createServiceClient(env);
  const provider = new RazorpayAdapter(
    { mode: "record", fixtures: new FixtureStore(), ledger: new MemoryLedger() },
    { keyId: env.RAZORPAY_KEY_ID, keySecret: env.RAZORPAY_KEY_SECRET, webhookSecret: env.RAZORPAY_WEBHOOK_SECRET, planId: env.RAZORPAY_PLAN_ID, appEnv: env.APP_ENV },
  );

  const { data: profile } = await db.from("profiles").select("user_id").eq("email", EMAIL).maybeSingle();
  let userId = profile?.user_id;
  if (!userId) {
    const { data, error } = await db.auth.admin.createUser({ email: EMAIL, email_confirm: true });
    if (error || !data.user) throw new Error(`create test user: ${error?.message}`);
    userId = data.user.id;
  }
  await db.from("profiles").update({ concierge: false }).eq("user_id", userId);

  const cmd = process.argv[2] ?? "status";
  if (cmd === "start") {
    const r = await startRazorpayCheckout({ db, provider }, userId);
    if ("error" in r) throw new Error(r.error);
    const { data: row } = await db.from("subscriptions").select("razorpay_subscription_id").eq("user_id", userId).single();
    console.log(`test user: ${EMAIL}\nsubscription: ${row?.razorpay_subscription_id}\n${"url" in r ? `checkout: ${r.url}` : `already paid at Razorpay (active: ${r.active}); no new subscription was created`}`);
    return;
  }
  const { data: row } = await db.from("subscriptions").select("provider, status, provider_status, current_period_end, cancel_at_period_end, card_network, needs_manual_renewal, razorpay_subscription_id, razorpay_customer_id").eq("user_id", userId).maybeSingle();
  if (!row?.razorpay_subscription_id) throw new Error("No subscription yet: run start first.");
  if (cmd === "cancel") {
    console.log(JSON.stringify(await cancelRazorpayAtPeriodEnd({ db, provider }, userId)));
  }
  if (cmd === "abandon") {
    // Cancel immediately (a stuck or unwanted test subscription); the next `start` then creates a fresh one.
    try {
      await provider.cancelSubscription(row.razorpay_subscription_id, { atPeriodEnd: false }, ctx);
      console.log(`cancelled ${row.razorpay_subscription_id}`);
    } catch (e) {
      console.log(`Razorpay refused to cancel ${row.razorpay_subscription_id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  const live = await provider.fetchSubscription(row.razorpay_subscription_id, ctx);
  const { data: rowAfter } = await db.from("subscriptions").select("provider, status, provider_status, current_period_end, cancel_at_period_end, card_network, needs_manual_renewal").eq("user_id", userId).single();
  const { count } = await db.from("processed_events").select("id", { count: "exact", head: true }).eq("source", "razorpay");
  console.log(JSON.stringify({ razorpay: { status: live.providerStatus, currentPeriodEnd: live.currentPeriodEnd, hasCustomer: !!live.customerId }, stored: rowAfter, razorpayEventsProcessed: count }, null, 2));
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
});
