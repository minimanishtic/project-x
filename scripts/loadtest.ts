// Mini load test (BUILD_PLAN 2.10): N synthetic users through a full cycle at the same time, on the local stack,
// with the offline demo model and stubbed job boards and Apollo (fixtures). Gates are decided automatically.
//   pnpm loadtest --users 10
// Measures: lost runs, cross-user data access (RLS), duplicate sends, gate resume latency.
import { createClient } from "@supabase/supabase-js";
import { DemoLlm } from "@app/agents";
import { MemoryTracer } from "@app/integrations/langfuse";
import type { Database } from "@app/schemas";
import { decideGate } from "../apps/web/lib/gates";
import { markSent } from "../apps/web/lib/outreach";
import { asRole, connect, createUser, localKeys, visibleCount } from "../supabase/tests/helpers";
import { MemoryTokens } from "../trigger/test/memory-tokens";
import { SYNTHETIC_CV } from "../trigger/test/synthetic";
import { runCampaign, runCompanyPipeline, type WorkflowDeps } from "../trigger/src/workflow";

const N = Number(process.argv[process.argv.indexOf("--users") + 1] || 10);
const COMPANIES_PER_USER = 2;
const TIMEOUT_MS = 20 * 60_000;

async function main() {
  const pgc = await connect();
  const k = localKeys();
  const db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  const tokens = new MemoryTokens();
  const pipelines: Promise<unknown>[] = [];
  const job = (company: string) => ({ source: "greenhouse" as const, source_job_id: `${company}-1`, title: "Senior Product Manager", company, url: `https://jobs.example/${encodeURIComponent(company)}/1`, location: "Remote", country: "US", remote: true, posted_at: "2026-09-20T00:00:00Z", description: "Own onboarding. 8+ years." });
  const deps: WorkflowDeps = {
    db, llm: new DemoLlm(), tokens, notify: { gateReady: async () => {} },
    sources: {
      ats: { jobs: async (_p: string, _s: string, company: string) => [job(company)] } as never,
      careers: { read: async () => ({ html: '<a href="https://jobs.lever.co/demo">Jobs</a>', jobs: [] }) } as never,
      apify: { search: async () => [] } as never,
    },
    apollo: {
      searchPeople: async ({ domain }: { domain: string }) => [{ apollo_id: `${domain}-vp`, first_name: "Vee", title: "VP Product" }, { apollo_id: `${domain}-head`, first_name: "Hal", title: "Head of Product" }],
      enrich: async (ids: string[]) => ids.map((id) => ({ apollo_id: id, name: `${id} Person`, title: "VP Product", email: `${id.replace(/[^a-z0-9]/gi, "")}@example.com`, email_status: "verified" as const })),
    },
    storage: { upload: async () => {} },
    tracer: new MemoryTracer(),
    ops: { send: async () => ({ delivered: false }) },
    appEnv: "local",
    now: () => new Date(),
    startCompanyPipeline: async (id) => void pipelines.push(runCompanyPipeline(deps, id)),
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

  // Copy-to-send: mark every approved first email sent twice; the second must be refused (no duplicates).
  let sends = 0, duplicates = 0;
  for (const u of users) {
    const msgs = (await pgc.query(`select m.id from outreach_messages m join user_companies uc on uc.id=m.user_company_id where uc.campaign_id=$1 and m.kind='initial' and m.status='approved'`, [u.campaignId])).rows;
    for (const m of msgs) {
      if ((await markSent(db, u.userId, m.id)).status === 200) sends++;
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
  latencies.sort((a, b) => a - b);
  const pct = (p: number) => latencies[Math.min(latencies.length - 1, Math.floor(p * (latencies.length - 1)))] ?? 0;
  const result = {
    users: N, companiesPerUser: COMPANIES_PER_USER, wallClockSeconds: Math.round((Date.now() - started) / 1000),
    lostCampaigns, lostPipelines, companyStatuses: statuses, sends, duplicateSends: duplicates, crossUserRowsVisible: crossRows,
    gateDecisions: decided.size, gateResumeLatencyMs: { p50: pct(0.5), p95: pct(0.95), max: latencies.at(-1) ?? 0 },
    slo: { zeroLostRuns: lostCampaigns === 0 && lostPipelines === 0, noCrossUserData: crossRows === 0, gateResumeUnder10Min: (latencies.at(-1) ?? 0) < 600_000, zeroDuplicateSends: duplicates === 0 },
  };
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
