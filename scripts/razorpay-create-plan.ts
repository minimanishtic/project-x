// Creates the $99/month USD Razorpay plan (BUILD_PLAN S.3, D122), or finds the one this script made before.
// TEST MODE ONLY: refuses any key id that does not start with rzp_test_. Prints the plan id; never prints key values.
//   pnpm billing:create-plan            (reads .env.local: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET)
// Then put the printed id in .env.local as RAZORPAY_PLAN_ID.
// Docs: https://razorpay.com/docs/api/payments/subscriptions/create-plan/ (amount in subunits: 9900 = $99.00)
//       https://razorpay.com/docs/payments/subscriptions/faqs/ (USD subscriptions need international payments enabled)
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { serverEnv } from "@app/core/env";
import { FixtureStore, MemoryLedger } from "@app/integrations/base";
import { RazorpayAdapter, type RazorpayPlan } from "@app/integrations/razorpay";

export const PLAN = { name: "Project X monthly", amountMinor: 9900, currency: "USD", description: "Targeted job search, 15 companies per cycle. $99 a month.", notes: { app: "project-x", plan: "monthly-99-usd" } };

export function isOurPlan(p: RazorpayPlan): boolean {
  const notes = p.notes && !Array.isArray(p.notes) ? p.notes : {};
  return notes.app === PLAN.notes.app && notes.plan === PLAN.notes.plan && p.period === "monthly" && p.interval === 1 && p.item.amount === PLAN.amountMinor && p.item.currency === PLAN.currency;
}

async function main() {
  const env = serverEnv();
  if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) throw new Error("NEEDS-KEY: RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in .env.local");
  if (!env.RAZORPAY_KEY_ID.startsWith("rzp_test_")) throw new Error("Refusing: this script runs in Razorpay test mode only (key id must start with rzp_test_).");
  const ctx = { userId: null, campaignId: null, step: "billing-create-plan" };
  const rzp = new RazorpayAdapter(
    { mode: "off", fixtures: new FixtureStore(), ledger: new MemoryLedger() },
    { keyId: env.RAZORPAY_KEY_ID, keySecret: env.RAZORPAY_KEY_SECRET, webhookSecret: undefined, planId: undefined, appEnv: env.APP_ENV },
  );
  const existing = (await rzp.listPlans(ctx)).find(isOurPlan);
  const plan = existing ?? (await rzp.createPlan(PLAN, ctx));
  console.log(`${existing ? "found existing" : "created"} plan: ${plan.id} (${plan.item.currency} ${plan.item.amount / 100}/month)`);
  console.log(`add to .env.local: RAZORPAY_PLAN_ID=${plan.id}`);
}

// fileURLToPath: the repo path has a space, which import.meta.url encodes.
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  });
}
