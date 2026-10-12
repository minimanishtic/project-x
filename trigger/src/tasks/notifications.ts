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
    const { RazorpayAdapter } = await import("@app/integrations/razorpay");
    const { FixtureStore } = await import("@app/integrations/base");
    const { DbLedger } = await import("@app/integrations/db");
    const razorpay = env.RAZORPAY_KEY_ID
      ? new RazorpayAdapter(
          { mode: env.FIXTURE_MODE === "replay" ? "off" : env.FIXTURE_MODE, fixtures: new FixtureStore(), ledger: new DbLedger(s.db) },
          { keyId: env.RAZORPAY_KEY_ID, keySecret: env.RAZORPAY_KEY_SECRET, webhookSecret: env.RAZORPAY_WEBHOOK_SECRET, planId: env.RAZORPAY_PLAN_ID, appEnv: env.APP_ENV },
        )
      : null;
    return processDeletions({
      db: s.db,
      cancelSubscription: stripe ? (id) => stripe.cancelSubscription(id) : undefined,
      cancelRazorpay: razorpay ? (id) => razorpay.cancelSubscription(id, { atPeriodEnd: false }, { userId: null, campaignId: null, step: "account-deletion" }) : undefined,
      log: console.warn,
    });
  },
});

// SPEC 17 monitor every 15 minutes (BUILD_PLAN 5.3). Queue depth comes from the Trigger.dev queues API:
// https://trigger.dev/docs/management/queues/retrieve ({ type: "task", name } -> { queued, running }).
export const opsMonitor = schedules.task({
  id: "ops-monitor",
  cron: "*/15 * * * *",
  concurrency: { total: 1 },
  run: async () => {
    const { runMonitor } = await import("../monitor");
    const { createOpsAlerter } = await import("@app/integrations/ops");
    const { queues } = await import("@trigger.dev/sdk");
    const env = serverEnv();
    const db = createServiceClient(env);
    const ops = createOpsAlerter({ webhookUrl: env.N8N_ALERT_WEBHOOK_URL, appEnv: env.APP_ENV });
    // Both workflow task queues draw on the claude-realtime limit, so their waiting runs are its backlog.
    const queueDepth = async () => {
      const qs = await Promise.all(["campaign", "company-pipeline"].map((name) => queues.retrieve({ type: "task", name })));
      return qs.reduce((n, q) => n + (q.queued ?? 0), 0);
    };
    return runMonitor({ db, ops, now: () => new Date(), queueDepth });
  },
});
