import { task } from "@trigger.dev/sdk";
import { serverEnv } from "@app/core/env";
import { FixtureStore } from "@app/integrations/base";
import { DbLedger, DbResultCache, createServiceClient } from "@app/integrations/db";
import { createOpsAlerter } from "@app/integrations/ops";
import { cvReadingCrashed, parseCv } from "../cv";
import { llmFor } from "../deps";

export const parseCvTask = task({
  id: "parse-cv",
  maxDuration: 300,
  run: async (payload: { userId: string; path: string }) => {
    const env = serverEnv();
    const db = createServiceClient(env);
    const llm = llmFor(env, db, { mode: env.FIXTURE_MODE, fixtures: new FixtureStore(), ledger: new DbLedger(db), cache: new DbResultCache(db) });
    const ops = createOpsAlerter({ webhookUrl: env.N8N_ALERT_WEBHOOK_URL, appEnv: env.APP_ENV });
    return parseCv({ db, llm, ops }, payload.userId, payload.path);
  },
  // Runs once all retries are used up (https://trigger.dev/docs/tasks/overview, onFailure): the page must not stay on "reading".
  onFailure: async ({ payload, error }) => {
    const env = serverEnv();
    const ops = createOpsAlerter({ webhookUrl: env.N8N_ALERT_WEBHOOK_URL, appEnv: env.APP_ENV });
    await cvReadingCrashed({ db: createServiceClient(env), ops }, payload.userId, payload.path, error);
  },
});
