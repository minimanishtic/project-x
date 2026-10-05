import "server-only";
import { serverEnv } from "@app/core/env";
import { FixtureStore } from "@app/integrations/base";
import { DbLedger, createServiceClient } from "@app/integrations/db";
import { GmailAdapter } from "@app/integrations/gmail";

export function gmailAdapter(): GmailAdapter {
  const env = serverEnv();
  // OAuth and sends cannot be replayed from fixtures (one-time codes, real mail), so replay mode means live-or-not-configured.
  return new GmailAdapter(
    { mode: env.FIXTURE_MODE === "replay" ? "off" : env.FIXTURE_MODE, fixtures: new FixtureStore(), ledger: new DbLedger(createServiceClient(env)) },
    { clientId: env.GOOGLE_OAUTH_CLIENT_ID, clientSecret: env.GOOGLE_OAUTH_CLIENT_SECRET, redirectUri: env.GOOGLE_OAUTH_REDIRECT_URI ?? `${env.NEXT_PUBLIC_APP_URL}/api/gmail/callback`, appEnv: env.APP_ENV, allowlist: env.EMAIL_ALLOWLIST },
  );
}

export const GMAIL_COOKIE = "px_gmail_oauth";
