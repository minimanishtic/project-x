// Load test (BUILD_PLAN 2.10, 5.1, 5.2): N synthetic users through a full cycle at the same time, on the local stack,
// with the offline demo model and stubbed job boards and Apollo (fixtures). Gates are decided automatically.
//   pnpm loadtest --users 100 --llm-latency-ms 1500 --claude-limit 20 --per-user-pipelines 3 --gmail-share 0.5
// Production limits are emulated in-process: a shared pool for model calls (claude-realtime) and a per-user pipeline
// pool (company-pipeline perKey). A share of users sends through the real Gmail adapter and dispatcher into a sink.
// Measures: lost runs, cross-user data access (RLS), duplicate sends, gate resume latency, model-pool wait, alerts.
import { createClient } from "@supabase/supabase-js";
import { DemoLlm, type LlmClient } from "@app/agents";
import { FixtureStore, MemoryLedger } from "@app/integrations/base";
import { pgrstRetryFetch } from "@app/integrations/db";
import { GmailAdapter } from "@app/integrations/gmail";
import type { OpsAlert } from "@app/integrations/ops";
import { MemoryTracer } from "@app/integrations/langfuse";
import type { Database } from "@app/schemas";
import { decideGate } from "../apps/web/lib/gates";
import { markSent } from "../apps/web/lib/outreach";
import { asRole, connect, createUser, localKeys, visibleCount } from "../supabase/tests/helpers";
import { MemoryTokens } from "../trigger/test/memory-tokens";
import { SYNTHETIC_CV } from "../trigger/test/synthetic";
import { runMonitor } from "../trigger/src/monitor";
import { dispatchSends } from "../trigger/src/send";
import { runCampaign, runCompanyPipeline, type WorkflowDeps } from "../trigger/src/workflow";

const arg = (name: string, def: number) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? Number(process.argv[i + 1]) : def;
};
const N = arg("users", 10);
const LLM_LATENCY_MS = arg("llm-latency-ms", 0);
const CLAUDE_LIMIT = arg("claude-limit", 20);
const PER_USER_PIPELINES = arg("per-user-pipelines", 3);
const GMAIL_SHARE = arg("gmail-share", 0);
/** Give each user's search its own contacts (as 100 real users would mostly reach different people). Off: all users
 * share the demo companies' two contacts, which exercises collision control instead of send volume. */
const DISTINCT_CONTACTS = process.argv.includes("--distinct-contacts");
let contactSalt = 0;
const letters = (n: number): string => (n <= 0 ? "" : letters(Math.floor((n - 1) / 26)) + String.fromCharCode(97 + ((n - 1) % 26)));
const COMPANIES_PER_USER = 2;
const TIMEOUT_MS = 30 * 60_000;

/** Counting semaphore with queue-depth and wait-time stats (stands in for a Trigger.dev concurrency limit). */
class Pool {
  private active = 0;
  private readonly waiting: (() => void)[] = [];
  maxQueued = 0;
  waits: number[] = [];
  constructor(private readonly size: number) {}
  async run<T>(fn: () => Promise<T>): Promise<T> {
    const t0 = Date.now();
    if (this.active >= this.size) {
      await new Promise<void>((r) => {
        this.waiting.push(r);
        this.maxQueued = Math.max(this.maxQueued, this.waiting.length);
      });
    }
    this.active++;
    this.waits.push(Date.now() - t0);
    try {
      return await fn();
    } finally {
      this.active--;
      this.waiting.shift()?.();
    }
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const claudePool = new Pool(CLAUDE_LIMIT);
/** Demo model behind the shared pool, with jittered latency (0.5x to 1.5x) like real calls. */
class PooledLlm implements LlmClient {
  constructor(private readonly inner: LlmClient) {}
  structured: LlmClient["structured"] = (req) =>
    claudePool.run(async () => {
      if (LLM_LATENCY_MS) await sleep(LLM_LATENCY_MS * (0.5 + Math.random()));
      return this.inner.structured(req);
    });
}

async function main() {
  const pgc = await connect();
  const k = localKeys();
  // Same client options as production (createServiceClient), including the PostgREST no-connection retry.
  const db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false }, global: { fetch: pgrstRetryFetch() } });
  const tokens = new MemoryTokens();
  const pipelines: Promise<unknown>[] = [];
  const userPools = new Map<string, Pool>();
  const poolFor = (userId: string) => userPools.get(userId) ?? userPools.set(userId, new Pool(PER_USER_PIPELINES)).get(userId)!;
  const job = (company: string) => ({ source: "greenhouse" as const, source_job_id: `${company}-1`, title: "Senior Product Manager", company, url: `https://jobs.example/${encodeURIComponent(company)}/1`, location: "Remote", country: "US", remote: true, posted_at: "2026-09-20T00:00:00Z", description: "Own onboarding. 8+ years." });
  const deps: WorkflowDeps = {
    db, llm: new PooledLlm(new DemoLlm()), tokens, notify: { gateReady: async () => {} },
    sources: {
      ats: { jobs: async (_p: string, _s: string, company: string) => [job(company)] } as never,
      careers: { read: async () => ({ html: '<a href="https://jobs.lever.co/demo">Jobs</a>', jobs: [] }) } as never,
      apify: { search: async () => [] } as never,
    },
    apollo: {
      searchPeople: async ({ domain }: { domain: string }) => {
        // Letters, not digits: names end up in emails and the fact-lock rejects numbers that are not in the CV.
        const s = DISTINCT_CONTACTS ? `-${letters(++contactSalt)}` : "";
        return [{ apollo_id: `${domain}-vp${s}`, first_name: "Vee", title: "VP Product" }, { apollo_id: `${domain}-head${s}`, first_name: "Hal", title: "Head of Product" }];
      },
      enrich: async (ids: string[]) => ids.map((id) => ({ apollo_id: id, name: `${id} Person`, title: "VP Product", email: `${id.replace(/[^a-z0-9]/gi, "")}@example.com`, email_status: "verified" as const })),
    },
    storage: { upload: async () => {} },
    tracer: new MemoryTracer(),
    ops: { send: async () => ({ delivered: false }) },
    appEnv: "local",
    appUrl: "http://localhost:3000",
    now: () => new Date(),
    startCompanyPipeline: async (id, userId) => {
      const p = poolFor(userId).run(() => runCompanyPipeline(deps, id));
      p.catch(() => {}); // counted as a lost run below, never an unhandled rejection
      pipelines.push(p);
    },
  };

  const users: { userId: string; campaignId: string }[] = [];
  for (let i = 0; i < N; i++) {
    const userId = await createUser(pgc, `load${i}`);
    await pgc.query(`update profiles set cv_json=$2, preferences_json=$3, function='product', concierge=false where user_id=$1`, [userId, SYNTHETIC_CV, {
      target_markets: ["US", "IN"], locations: { preferred: ["Remote"], relocation_ok: [], excluded_onsite: [] }, remote: "any", seniority_levels: ["senior_ic", "manager"],
      min_years_required: 6, company_stages: ["series_a", "series_b", "series_c"], industries_in: ["fintech"], industries_out: [], role_families_out: [], target_lanes: ["product"], salary_floor: null, notes: "",
    }]);
    await pgc.query(`insert into subscriptions (user_id, status) values ($1,'active')`, [userId]);
    users.push({ userId, campaignId: (await pgc.query(`insert into campaigns (user_id, state) values ($1,'draft') returning id`, [userId])).rows[0].id });
  }

  const latencies: number[] = [];
  const started = Date.now();
  const campaigns = users.map((u) => runCampaign(deps, u.campaignId));

  // Gate driver: decide every waiting gate for these users; latency = decision until that gate's run moves on.
  const decided = new Set<string>();
  const ids = users.map((u) => u.campaignId);
  let done = false;
  const driver = (async () => {
    while (!done && Date.now() - started < TIMEOUT_MS) {
      const { rows } = await pgc.query(`select g.id, g.kind, g.campaign_id, g.user_company_id, c.user_id from gates g join campaigns c on c.id=g.campaign_id where g.status='waiting' and g.campaign_id = any($1)`, [ids]);
      for (const g of rows) {
        if (decided.has(g.id)) continue;
        decided.add(g.id);
        let body: unknown;
        if (g.kind === "g1") body = { kind: "g1", approved: true };
        if (g.kind === "g2") {
          const ucs = (await pgc.query(`select id from user_companies where campaign_id=$1 order by fit_score desc`, [g.campaign_id])).rows.map((r) => r.id);
          body = { kind: "g2", companies: ucs.map((id: string, i: number) => (i < COMPANIES_PER_USER ? { userCompanyId: id, approve: true } : { userCompanyId: id, approve: false, reason: "other" })) };
        }
        if (g.kind === "g3") body = { kind: "g3", problemStatementId: (await pgc.query(`select selected_problem_id from user_companies where id=$1`, [g.user_company_id])).rows[0].selected_problem_id, assignmentVersion: 1, approve: true };
        if (g.kind === "g4") body = { kind: "g4", roleIds: [], cvApproved: true };
        if (g.kind === "g5") body = { kind: "g5", messages: (await pgc.query(`select id from outreach_messages where user_company_id=$1 and kind='initial'`, [g.user_company_id])).rows.map((m) => ({ messageId: m.id, action: "approve" })) };
        const before = await progressMarker(pgc, g.campaign_id, g.user_company_id);
        const t0 = Date.now();
        const r = await decideGate({ db, completeToken: tokens.complete }, g.user_id, g.id, body);
        if (r.status !== 200) throw new Error(`gate ${g.kind} decision failed: ${JSON.stringify(r.body)}`);
        void (async () => {
          for (;;) {
            if ((await progressMarker(pgc, g.campaign_id, g.user_company_id)) !== before) return latencies.push(Date.now() - t0);
            if (Date.now() - t0 > TIMEOUT_MS) return;
            await new Promise((res) => setTimeout(res, 50));
          }
        })();
      }
      await new Promise((r) => setTimeout(r, 100));
    }
  })();

  const campaignResults = await Promise.allSettled(campaigns);
  // Wait until every pipeline has been created and finished.
  let settled: PromiseSettledResult<unknown>[] = [];
  while (Date.now() - started < TIMEOUT_MS) {
    const count = pipelines.length;
    settled = await Promise.allSettled(pipelines);
    if (pipelines.length === count && count >= N * COMPANIES_PER_USER) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  done = true;
  await driver;

  // Sending. Gmail users: real adapter + dispatcher into a sink, two dispatchers racing per tick, clock moved through
  // New York business hours. Copy-to-send users: every approved first email marked sent twice (second must fail).
  const gmailUsers = users.slice(0, Math.round(N * GMAIL_SHARE));
  const sink: { messageId: string; to: string }[] = [];
  const fakeGoogle = async (url: string, init?: RequestInit) => {
    if (url.endsWith("/token")) return new Response(JSON.stringify({ access_token: "ya29.load", expires_in: 3599 }));
    const raw = Buffer.from((JSON.parse(String(init?.body)) as { raw: string }).raw, "base64url").toString();
    await sleep(150);
    sink.push({ messageId: /^Message-ID: (.+)$/m.exec(raw)![1]!.trim(), to: /^To: (.+)$/m.exec(raw)![1]!.trim() });
    return new Response(JSON.stringify({ id: `g${sink.length}`, threadId: `t${sink.length}` }));
  };
  for (const u of gmailUsers) {
    const mb = (await pgc.query(`insert into mailboxes (user_id, email, status, google_sub, connected_at) values ($1,$2,'connected',$3, now()) returning id`, [u.userId, `load-${u.userId.slice(0, 8)}@gmail.test`, `sub-${u.userId}`])).rows[0].id;
    await db.rpc("mailbox_token_put", { p_mailbox_id: mb, p_token: "rt-load" });
  }
  const gmail = new GmailAdapter({ mode: "off", fixtures: new FixtureStore("/tmp/claude-501/fx-load"), ledger: new MemoryLedger() }, { clientId: "c", clientSecret: "s", redirectUri: "http://x/cb", appEnv: "production", allowlist: [] }, () => {}, fakeGoogle as never);
  let clock = new Date("2026-10-06T13:00:00Z"); // Tuesday 09:00 New York
  const gmailIds = gmailUsers.map((u) => u.userId);
  const sendStarted = Date.now();
  for (let tick = 0; tick < 12 * 8 * 3 && gmailIds.length; tick++) {
    const sendDeps = { db, gmail, resend: { send: async () => ({ sent: true as const, id: "r" }) } as never, appUrl: "http://x", now: () => clock, userIds: gmailIds };
    await Promise.all([dispatchSends(sendDeps), dispatchSends(sendDeps)]);
    const left = (await pgc.query(`select count(*)::int n from outreach_messages m join user_companies uc on uc.id=m.user_company_id join campaigns c on c.id=uc.campaign_id where c.user_id = any($1) and m.kind='initial' and m.status in ('approved','sending') and m.send_via is distinct from 'manual'`, [gmailIds])).rows[0].n;
    if (!left) break;
    clock = new Date(clock.getTime() + 5 * 60_000);
  }
  const gmailSendSeconds = Math.round((Date.now() - sendStarted) / 1000);
  const gmailDuplicates = sink.length - new Set(sink.map((m) => m.messageId)).size;
  const gmailSkips = (await pgc.query(`select coalesce(m.send_error, m.status) reason, count(*)::int n from outreach_messages m join user_companies uc on uc.id=m.user_company_id join campaigns c on c.id=uc.campaign_id where c.user_id = any($1) and m.kind='initial' and m.status <> 'sent' group by 1`, [gmailIds])).rows;

  let sends = 0, duplicates = 0, collisions = 0;
  for (const u of users.slice(gmailUsers.length)) {
    const msgs = (await pgc.query(`select m.id from outreach_messages m join user_companies uc on uc.id=m.user_company_id where uc.campaign_id=$1 and m.kind='initial' and m.status='approved'`, [u.campaignId])).rows;
    for (const m of msgs) {
      const r = await markSent(db, u.userId, m.id);
      if (r.status === 200) sends++;
      else if ("error" in r.body && /Someone else contacted/.test(r.body.error)) collisions++;
      if ((await markSent(db, u.userId, m.id)).status === 200) duplicates++;
    }
  }

  // Cross-user isolation under load: each user reads every other user's campaign rows through RLS.
  let crossRows = 0;
  for (const a of users.slice(0, 3)) {
    for (const b of users) {
      if (a === b) continue;
      for (const sql of [
        `select 1 from campaigns where id='${b.campaignId}'`,
        `select 1 from user_companies where campaign_id='${b.campaignId}'`,
        `select 1 from gates where campaign_id='${b.campaignId}'`,
        `select 1 from usage_ledger where campaign_id='${b.campaignId}'`,
      ]) {
        const n = await asRole(pgc, a.userId, () => visibleCount(pgc, sql));
        if (typeof n === "number") crossRows += n;
      }
    }
  }

  const statuses = (await pgc.query(`select uc.status, count(*)::int n from user_companies uc where uc.campaign_id = any($1) and uc.status <> 'rejected' group by uc.status`, [ids])).rows;
  const lostCampaigns = campaignResults.filter((r) => r.status === "rejected" || (r.value as { state: string }).state !== "active").length;
  const lostPipelines = settled.filter((r) => r.status === "rejected" || r.value !== "tracking").length + Math.max(0, N * COMPANIES_PER_USER - settled.length);
  // Monitor over the run's data: which SPEC 17 alerts would have fired.
  const alerts: OpsAlert[] = [];
  await pgc.query(`update app_settings set value_json='{}' where key='monitor_state'`);
  const monitor = await runMonitor({ db, ops: { send: async (a) => (alerts.push(a), { delivered: true }) }, now: () => new Date(), queueDepth: async () => claudePool.maxQueued });
  const spend = (await pgc.query(`select coalesce(sum(cost_usd),0)::float usd, count(*) filter (where not is_fixture)::int live from usage_ledger where campaign_id = any($1)`, [ids])).rows[0];

  latencies.sort((a, b) => a - b);
  const pct = (p: number) => latencies[Math.min(latencies.length - 1, Math.floor(p * (latencies.length - 1)))] ?? 0;
  const waits = [...claudePool.waits].sort((a, b) => a - b);
  const wpct = (p: number) => waits[Math.min(waits.length - 1, Math.floor(p * (waits.length - 1)))] ?? 0;
  const result = {
    users: N, companiesPerUser: COMPANIES_PER_USER, settings: { llmLatencyMs: LLM_LATENCY_MS, claudeLimit: CLAUDE_LIMIT, perUserPipelines: PER_USER_PIPELINES, gmailShare: GMAIL_SHARE, distinctContacts: DISTINCT_CONTACTS },
    wallClockSeconds: Math.round((Date.now() - started) / 1000), modelCalls: waits.length,
    modelPool: { maxQueued: claudePool.maxQueued, waitMs: { p50: wpct(0.5), p95: wpct(0.95), max: waits.at(-1) ?? 0 } },
    lostCampaigns, lostPipelines, companyStatuses: statuses,
    copyToSend: { users: N - gmailUsers.length, sends, refusedSecondMark: sends - duplicates, duplicateSends: duplicates, blockedByCollision: collisions },
    gmail: { users: gmailUsers.length, sends: sink.length, duplicateSends: gmailDuplicates, notSent: gmailSkips, dispatchSeconds: gmailSendSeconds },
    crossUserRowsVisible: crossRows,
    gateDecisions: decided.size, gateResumeLatencyMs: { p50: pct(0.5), p95: pct(0.95), max: latencies.at(-1) ?? 0 },
    spend: { usd: spend.usd, liveCalls: spend.live, note: "demo model and fixtures: no live vendor spend" },
    alertsFired: monitor.fired, alerts: alerts.map((a) => `${a.kind}: ${a.title}`),
    slo: { zeroLostRuns: lostCampaigns === 0 && lostPipelines === 0, noCrossUserData: crossRows === 0, gateResumeUnder10Min: (latencies.at(-1) ?? 0) < 600_000, zeroDuplicateSends: duplicates === 0 && gmailDuplicates === 0 },
  };
  if (lostPipelines || lostCampaigns) {
    const why = (await pgc.query(`select action, after_json from audit_log where subject_user_id = any($1) and action like 'stage.%' limit 5`, [users.map((u) => u.userId)])).rows;
    const rejected = settled.filter((r) => r.status === "rejected").slice(0, 3).map((r) => String((r as PromiseRejectedResult).reason));
    console.error("[loadtest] failures:", JSON.stringify({ audits: why, rejected }, null, 2));
  }
  console.log(JSON.stringify(result, null, 2));
  await pgc.query(`delete from auth.users where id = any($1)`, [users.map((u) => u.userId)]);
  await pgc.end();
  process.exit(Object.values(result.slo).every(Boolean) ? 0 : 1);
}

async function progressMarker(pgc: Awaited<ReturnType<typeof connect>>, campaignId: string, userCompanyId: string | null): Promise<string> {
  const c = (await pgc.query(`select state from campaigns where id=$1`, [campaignId])).rows[0]?.state;
  const uc = userCompanyId ? (await pgc.query(`select status from user_companies where id=$1`, [userCompanyId])).rows[0]?.status : "";
  const g = (await pgc.query(`select count(*)::int n from gates where campaign_id=$1`, [campaignId])).rows[0].n;
  return `${c}|${uc}|${g}`;
}

void main();
