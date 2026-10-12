import "server-only";
import { serverEnv } from "@app/core/env";
import { FixtureStore } from "@app/integrations/base";
import { DbLedger, createServiceClient } from "@app/integrations/db";
import { RazorpayAdapter } from "@app/integrations/razorpay";

/** The billing provider (D98, D122). Payments cannot be replayed from fixtures, so replay mode means live-or-not-configured. */
export function razorpayAdapter(): RazorpayAdapter {
  const env = serverEnv();
  return new RazorpayAdapter(
    { mode: env.FIXTURE_MODE === "replay" ? "off" : env.FIXTURE_MODE, fixtures: new FixtureStore(), ledger: new DbLedger(createServiceClient(env)) },
    { keyId: env.RAZORPAY_KEY_ID, keySecret: env.RAZORPAY_KEY_SECRET, webhookSecret: env.RAZORPAY_WEBHOOK_SECRET, planId: env.RAZORPAY_PLAN_ID, appEnv: env.APP_ENV },
  );
}
