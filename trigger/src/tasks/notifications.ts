// Scheduled notifications. Docs: https://trigger.dev/docs/tasks/scheduled
import { schedules } from "@trigger.dev/sdk";
import { serverEnv } from "@app/core/env";
import { FixtureStore } from "@app/integrations/base";
import { DbLedger, createServiceClient } from "@app/integrations/db";
import { ResendAdapter } from "@app/integrations/resend";
import { sendDailyDigests, sendGateReminders } from "../notify";

function setup() {
  const env = serverEnv();
  const db = createServiceClient(env);
  const resend = new ResendAdapter({ mode: env.FIXTURE_MODE, fixtures: new FixtureStore(), ledger: new DbLedger(db) }, { apiKey: env.RESEND_API_KEY, from: env.NOTIFY_FROM_EMAIL, appEnv: env.APP_ENV, allowlist: env.EMAIL_ALLOWLIST });
  return { db, resend, appUrl: env.NEXT_PUBLIC_APP_URL };
}

export const gateReminders = schedules.task({ id: "gate-reminders", cron: "15 * * * *", run: async () => { const s = setup(); return sendGateReminders(s.db, s.resend, s.appUrl); } });
export const dailyDigest = schedules.task({ id: "daily-digest", cron: "0 13 * * *", run: async () => { const s = setup(); return { sent: await sendDailyDigests(s.db, s.resend, s.appUrl) }; } });

export const accountDeletion = schedules.task({
  id: "account-deletion",
  cron: "30 3 * * *",
  run: async () => {
    const { processDeletions } = await import("../deletion");
    const { StripeAdapter } = await import("@app/integrations/stripe");
    const env = (await import("@app/core/env")).serverEnv();
    const s = setup();
    const stripe = env.STRIPE_SECRET_KEY ? new StripeAdapter({ secretKey: env.STRIPE_SECRET_KEY, webhookSecret: env.STRIPE_WEBHOOK_SECRET, priceId: env.STRIPE_PRICE_ID_MONTHLY, appEnv: env.APP_ENV }) : null;
    return processDeletions({ db: s.db, cancelSubscription: stripe ? (id) => stripe.cancelSubscription(id) : undefined, log: console.warn });
  },
});
