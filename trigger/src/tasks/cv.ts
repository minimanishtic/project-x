import { task } from "@trigger.dev/sdk";
import { serverEnv } from "@app/core/env";
import { FixtureStore } from "@app/integrations/base";
import { DbLedger, DbResultCache, createServiceClient } from "@app/integrations/db";
import { parseCv } from "../cv";
import { llmFor } from "../deps";

export const parseCvTask = task({
  id: "parse-cv",
  maxDuration: 300,
  run: async (payload: { userId: string; path: string }) => {
    const env = serverEnv();
    const db = createServiceClient(env);
    const llm = llmFor(env, db, { mode: env.FIXTURE_MODE, fixtures: new FixtureStore(), ledger: new DbLedger(db), cache: new DbResultCache(db) });
    return parseCv({ db, llm }, payload.userId, payload.path);
  },
});
