// Builds WorkflowDeps from the environment for Trigger.dev workers.
import { DemoLlm, assertDemoAllowed, type LlmClient } from "@app/agents";
import { serverEnv, type ServerEnv } from "@app/core/env";
import { FixtureStore } from "@app/integrations/base";
import { ApolloAdapter } from "@app/integrations/apollo";
import { createBudgetCheck } from "@app/integrations/budget";
import { ClaudeAdapter } from "@app/integrations/claude";
import { DbLedger, DbResultCache, createServiceClient, dbSpendSource, type Db } from "@app/integrations/db";
import { ApifyJobs, AtsFeeds, CareersPage } from "@app/integrations/jobs";
import { createTracer } from "@app/integrations/langfuse";
import { createOpsAlerter } from "@app/integrations/ops";
import { ApifyActorRunner, FreeSources, SpendGuard } from "@app/integrations/research";
import { ResendAdapter } from "@app/integrations/resend";
import { gateNotifier } from "./notify";
import { demoApollo, demoSources } from "./demo-sources";
import { dbRunCounter } from "./persist";
import { contactSourceFor } from "./stages/linkedin-contacts";
import { triggerTokens } from "./runtime";
import type { WorkflowDeps } from "./workflow";

/** LLM: the Claude adapter; the offline demo model only when LLM_MODE=demo and APP_ENV=local. */
export function llmFor(env: ServerEnv, db: Db, rt: ConstructorParameters<typeof ClaudeAdapter>[0]): LlmClient {
  if (process.env.LLM_MODE === "demo") {
    assertDemoAllowed(env.APP_ENV);
    return new DemoLlm();
  }
  const budget = createBudgetCheck({ appEnv: env.APP_ENV, devMaxLlmUsd: env.DEV_MAX_LLM_USD, spend: dbSpendSource(db) });
  return new ClaudeAdapter(rt, env.ANTHROPIC_API_KEY, budget); // NEEDS-KEY: ANTHROPIC_API_KEY for live calls
}

/** Database, Resend and app URL for the notification tasks (scheduled and drafts-ready). */
export function notifyDeps(): { db: Db; resend: ResendAdapter; appUrl: string } {
  const env = serverEnv();
  const db = createServiceClient(env);
  const resend = new ResendAdapter({ mode: env.FIXTURE_MODE, fixtures: new FixtureStore(), ledger: new DbLedger(db) }, { apiKey: env.RESEND_API_KEY, from: env.NOTIFY_FROM_EMAIL, appEnv: env.APP_ENV, allowlist: env.EMAIL_ALLOWLIST });
  return { db, resend, appUrl: env.NEXT_PUBLIC_APP_URL };
}

export function buildDeps(startCompanyPipeline: WorkflowDeps["startCompanyPipeline"], tokens: WorkflowDeps["tokens"] = triggerTokens): WorkflowDeps {
  const env = serverEnv();
  const db = createServiceClient(env);
  // D179: saved results let a retried or restarted run reuse paid calls.
  const rt = { mode: env.FIXTURE_MODE, fixtures: new FixtureStore(), ledger: new DbLedger(db), cache: new DbResultCache(db) };
  const demo = process.env.LLM_MODE === "demo" && env.APP_ENV === "local";
  const ops = createOpsAlerter({ webhookUrl: env.N8N_ALERT_WEBHOOK_URL, appEnv: env.APP_ENV });
  return {
    db,
    llm: llmFor(env, db, rt),
    tokens,
    notify: gateNotifier(db, new ResendAdapter(rt, { apiKey: env.RESEND_API_KEY, from: env.NOTIFY_FROM_EMAIL, appEnv: env.APP_ENV, allowlist: env.EMAIL_ALLOWLIST }), env.NEXT_PUBLIC_APP_URL, ops),
    // Demo mode (local only) stubs the job boards and Apollo too, so nothing needs a vendor key.
    liveSearch: !demo,
    sources: demo ? demoSources : { ats: new AtsFeeds(rt), careers: new CareersPage(rt), apify: new ApifyJobs(rt, env.APIFY_TOKEN, dbRunCounter(db)) },
    // Tool research (D192 to D202). Each company gets its own Apify spend cap; demo mode keeps the older path.
    research: demo
      ? undefined
      : (call, today, findUrls) => ({
          env: { apify: new ApifyActorRunner(rt, env.APIFY_TOKEN, new SpendGuard(Number(process.env.RESEARCH_APIFY_MAX_USD ?? "3"))), free: new FreeSources(rt, env.SEC_USER_AGENT), ctx: call, today },
          jobs: { ats: new AtsFeeds(rt), careers: new CareersPage(rt), apify: new ApifyJobs(rt, env.APIFY_TOKEN, dbRunCounter(db)) },
          findUrls,
        }),
    apollo: demo ? demoApollo : new ApolloAdapter(rt, env.APOLLO_API_KEY, Number(process.env.APOLLO_USD_PER_CREDIT ?? "0.03")),
    // D208: contacts come from the people research found on LinkedIn; Apollo stays available behind the setting.
    contactSource: contactSourceFor(process.env.CONTACTS_SOURCE, demo),
    storage: {
      async upload(path, bytes, contentType) {
        const { error } = await db.storage.from("generated").upload(path, bytes, { contentType, upsert: true });
        if (error) throw new Error(`storage upload ${path}: ${error.message}`);
      },
    },
    tracer: createTracer(env),
    ops,
    appEnv: env.APP_ENV,
    appUrl: env.NEXT_PUBLIC_APP_URL,
    now: () => new Date(),
    startCompanyPipeline,
  };
}
