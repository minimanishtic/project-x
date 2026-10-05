// Builds the dispatcher's dependencies from env; shared by the Trigger.dev task and the local worker.
import { serverEnv } from "@app/core/env";
import { FixtureStore } from "@app/integrations/base";
import { DbLedger, createServiceClient } from "@app/integrations/db";
import { GmailAdapter } from "@app/integrations/gmail";
import { ResendAdapter } from "@app/integrations/resend";
import type { SendDeps } from "./send";

export function sendDepsFromEnv(): SendDeps {
  const env = serverEnv();
  const db = createServiceClient(env);
  // Real sends cannot be replayed from fixtures, so replay means "live if configured".
  const rt = { mode: env.FIXTURE_MODE === "replay" ? ("off" as const) : env.FIXTURE_MODE, fixtures: new FixtureStore(), ledger: new DbLedger(db) };
  // NEEDS-KEY: GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET (no mailbox can connect without them, so a run finds none).
  const gmail = new GmailAdapter(rt, { clientId: env.GOOGLE_OAUTH_CLIENT_ID, clientSecret: env.GOOGLE_OAUTH_CLIENT_SECRET, redirectUri: env.GOOGLE_OAUTH_REDIRECT_URI, appEnv: env.APP_ENV, allowlist: env.EMAIL_ALLOWLIST });
  const resend = new ResendAdapter(rt, { apiKey: env.RESEND_API_KEY, from: env.NOTIFY_FROM_EMAIL, appEnv: env.APP_ENV, allowlist: env.EMAIL_ALLOWLIST });
  return { db, gmail, resend, appUrl: env.NEXT_PUBLIC_APP_URL, now: () => new Date(), log: console.warn, oauthAppTesting: env.GOOGLE_OAUTH_APP_TESTING };
}
