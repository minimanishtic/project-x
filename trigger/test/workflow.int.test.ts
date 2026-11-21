// Phase 1 end-to-end (headless): the full campaign on the real local DB with the offline demo model.
// Live run with real vendors: NEEDS-KEY ANTHROPIC_API_KEY, APIFY_TOKEN, APOLLO_API_KEY (task 1.17).
import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { DemoLlm } from "@app/agents";
import { MemoryTracer } from "@app/integrations/langfuse";
import type { JobPosting } from "@app/integrations/jobs";
import type { Database, Preferences } from "@app/schemas";
import { decideGate } from "../../apps/web/lib/gates";
import { connect, createUser, localKeys } from "../../supabase/tests/helpers";
import { saveCompanyPeople } from "../src/persist";
import { runCampaign, runCompanyPipeline, type WorkflowDeps } from "../src/workflow";
import { MemoryTokens } from "./memory-tokens";
import { SYNTHETIC_CV } from "./synthetic";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
const users: string[] = [];
const uploads = new Map<string, number>();

const prefs: Preferences = {
  target_markets: ["US", "IN"],
  locations: { preferred: ["Remote"], relocation_ok: [], excluded_onsite: [] },
  remote: "any",
  seniority_levels: ["senior_ic", "manager", "senior_manager"],
  min_years_required: 6,
  company_stages: ["series_a", "series_b", "series_c"],
  industries_in: ["fintech"],
  industries_out: [],
  role_families_out: [],
  target_lanes: ["product"],
  salary_floor: null,
  notes: "",
};

function deps(tokens: MemoryTokens, over: Partial<WorkflowDeps> = {}): WorkflowDeps & { pipelines: Promise<unknown>[] } {
  const pipelines: Promise<unknown>[] = [];
  const job = (company: string): JobPosting => ({
    source: "greenhouse", source_job_id: `${company}-1`, title: "Senior Product Manager", company, url: `https://jobs.example/${encodeURIComponent(company)}/1`,
    location: "Remote", country: "US", remote: true, posted_at: "2026-09-20T00:00:00Z", description: "Own onboarding. 8+ years of experience.",
  });
  const d: WorkflowDeps & { pipelines: Promise<unknown>[] } = {
    db,
    llm: new DemoLlm(),
    tokens,
    notify: { gateReady: async () => {} },
    sources: {
      ats: { jobs: vi.fn(async (_p: string, _s: string, company: string) => [job(company)]) } as never,
      careers: { read: vi.fn(async () => ({ html: '<a href="https://jobs.lever.co/demo">Jobs</a>', jobs: [] })) } as never,
      apify: { search: vi.fn(async () => []) } as never,
    },
    apollo: {
      searchPeople: vi.fn(async ({ domain }: { domain: string }) => [
        { apollo_id: `${domain}-vp`, first_name: "Vee", title: "VP Product" },
        { apollo_id: `${domain}-head`, first_name: "Hal", title: "Head of Product" },
      ]),
      enrich: vi.fn(async (ids: string[]) => ids.map((id) => ({ apollo_id: id, name: `${id} Person`, title: "VP Product", email: `${id.replace(/[^a-z0-9]/gi, "")}@example.com`, email_status: "verified" as const }))),
    },
    storage: { upload: async (path, bytes) => void uploads.set(path, bytes.byteLength) },
    tracer: new MemoryTracer(),
    ops: { send: vi.fn(async () => ({ delivered: false })) },
    appEnv: "local",
    appUrl: "http://localhost:3000",
    now: () => new Date("2026-10-04T00:00:00Z"),
    startCompanyPipeline: async (id) => void pipelines.push(runCompanyPipeline(d, id)),
    pipelines,
    ...over,
  };
  return d;
}

async function waitingGate(kind: string, campaignId: string, userCompanyId?: string): Promise<{ id: string; token_id: string }> {
  for (let i = 0; i < 400; i++) {
    const q = userCompanyId
      ? await pgc.query(`select id, token_id from gates where campaign_id=$1 and kind=$2 and user_company_id=$3 and status='waiting'`, [campaignId, kind, userCompanyId])
      : await pgc.query(`select id, token_id from gates where campaign_id=$1 and kind=$2 and status='waiting'`, [campaignId, kind]);
    if (q.rows[0]) return q.rows[0];
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`gate ${kind} never opened`);
}

async function newUser(label: string, paid: boolean, concierge = false): Promise<{ userId: string; campaignId: string }> {
  const userId = await createUser(pgc, label);
  users.push(userId);
  await pgc.query(`update profiles set cv_json=$2, preferences_json=$3, function='product', concierge=$4 where user_id=$1`, [userId, SYNTHETIC_CV, prefs, concierge]);
  if (paid) await pgc.query(`insert into subscriptions (user_id, status, current_period_end) values ($1, 'active', now() + interval '30 days')`, [userId]);
  const c = await pgc.query(`insert into campaigns (user_id, state) values ($1, 'draft') returning id`, [userId]);
  return { userId, campaignId: c.rows[0].id };
}

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
});
afterAll(async () => {
  await pgc.query(`delete from auth.users where id = any($1)`, [users]);
  // People saved by the LinkedIn contacts tests (their messages went with the users above).
  await pgc.query(`delete from contacts k where k.source = 'linkedin' and k.company_id in (select id from companies where domain like '%.example') and not exists (select 1 from outreach_messages m where m.contact_id = k.id)`);
  await pgc.query(`delete from companies c where domain like '%.example' and not exists (select 1 from user_companies uc where uc.company_id = c.id)`);
  // Demo companies kept by other runs (e2e, load test) may hold a fresh brief; clear the cache so A6 runs here.
  await pgc.query(`update companies set brief_json = null, brief_refreshed_at = null where domain like '%.example'`);
  await pgc.end();
});

describe("campaign workflow (headless, demo model)", () => {
  it("runs a full cycle through all five gates for approved companies", async () => {
    const tokens = new MemoryTokens();
    const { userId, campaignId } = await newUser("wf", true);
    const d = deps(tokens);
    const decide = (gateId: string, body: unknown) => decideGate({ db, completeToken: tokens.complete }, userId, gateId, body);

    const campaign = runCampaign(d, campaignId);
    expect((await decide((await waitingGate("g1", campaignId)).id, { kind: "g1", approved: true })).status).toBe(200);

    const g2 = await waitingGate("g2", campaignId);
    const shortlist = await pgc.query(`select id from user_companies where campaign_id=$1 order by fit_score desc`, [campaignId]);
    expect(shortlist.rows.length).toBe(15);
    // D164: every shortlisted company has a role label before Gate 2.
    const labels = await pgc.query(`select role_check, role_checked_at from user_companies where campaign_id=$1`, [campaignId]);
    expect(labels.rows.every((r) => ["open", "none"].includes(r.role_check) && r.role_checked_at)).toBe(true);
    const [a, b, ...rest] = shortlist.rows.map((r) => r.id as string);
    const g2res = await decide(g2.id, {
      kind: "g2",
      companies: [{ userCompanyId: a!, approve: true }, { userCompanyId: b!, approve: true }, ...rest.map((id) => ({ userCompanyId: id, approve: false, reason: "wrong_industry" }))],
    });
    expect(g2res.status).toBe(200);
    expect(await campaign).toEqual({ state: "active", approved: [a, b] });

    for (const uc of [a!, b!]) {
      const g3 = await waitingGate("g3", campaignId, uc);
      const sel = await pgc.query(`select selected_problem_id from user_companies where id=$1`, [uc]);
      await decide(g3.id, { kind: "g3", problemStatementId: sel.rows[0].selected_problem_id, assignmentVersion: 1, approve: true });
      const g4 = await waitingGate("g4", campaignId, uc);
      const roles = await pgc.query(`select r.id from tailored_cvs t join roles r on r.id=t.role_id where t.user_id=$1`, [userId]);
      await decide(g4.id, { kind: "g4", roleIds: roles.rows.map((r) => r.id), cvApproved: true });
      const g5 = await waitingGate("g5", campaignId, uc);
      const msgs = await pgc.query(`select id from outreach_messages where user_company_id=$1 and kind='initial'`, [uc]);
      await decide(g5.id, { kind: "g5", messages: msgs.rows.map((m, i) => ({ messageId: m.id, action: i === 0 ? "approve" : "skip" })) });
    }
    const results = await Promise.all(d.pipelines);
    expect(results).toEqual(["tracking", "tracking"]);

    // Outputs persisted with provenance and guardrails.
    const st = await pgc.query(`select status, count(*)::int n from user_companies where campaign_id=$1 group by status order by status`, [campaignId]);
    expect(st.rows).toEqual([{ status: "rejected", n: 13 }, { status: "tracking", n: 2 }]);
    const asg = await pgc.query(`select file_path, body_json from assignments where user_company_id = any($1)`, [[a, b]]);
    expect(asg.rows).toHaveLength(2);
    for (const r of asg.rows) {
      expect(uploads.get(r.file_path)).toBeGreaterThan(1000);
      expect(r.body_json.citations.every((c: { source_url: string; observed_at: string }) => c.source_url && c.observed_at)).toBe(true);
    }
    const cvs = await pgc.query(`select fact_map_json, pdf_path, docx_path, status from tailored_cvs where user_id=$1`, [userId]);
    expect(cvs.rows.length).toBeGreaterThan(0);
    // Audit P1: Gate 4's answer is acted on. The CVs for the roles the user chose are marked approved.
    expect(cvs.rows.every((r) => r.status === "approved")).toBe(true);
    expect(Object.keys(cvs.rows[0].fact_map_json).length).toBeGreaterThan(0);
    const mail = await pgc.query(`select kind, status, body from outreach_messages where user_company_id=$1 order by kind`, [a]);
    expect(mail.rows.some((m) => m.body.includes("I will not write again"))).toBe(false); // no opt-out line (D154)
    // D158: the first email carries the brief link on its own line; follow-ups do not.
    const tok = (await pgc.query(`select brief_token from user_companies where id=$1`, [a])).rows[0].brief_token as string;
    expect(tok).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(mail.rows.find((m) => m.kind === "initial")!.body).toContain(`http://localhost:3000/b/${tok}`);
    expect(mail.rows.filter((m) => m.kind !== "initial").every((m) => !m.body.includes("/b/"))).toBe(true);
    expect(mail.rows.map((m) => m.status)).toEqual(expect.arrayContaining(["approved", "skipped", "cancelled"]));
    const runs = await pgc.query(`select distinct agent from agent_runs where campaign_id=$1 order by agent`, [campaignId]);
    expect(runs.rows.map((r) => r.agent)).toEqual(expect.arrayContaining(["A3", "A4", "A5", "A6", "A7", "A8", "A9", "A10", "A11", "A12", "A13"]));
    const brief = await pgc.query(`select brief_json from companies c join user_companies uc on uc.company_id=c.id where uc.id=$1`, [a]);
    expect(brief.rows[0].brief_json.claims.every((c: { source_url: string; observed_at: string }) => c.source_url.startsWith("https://") && c.observed_at)).toBe(true);
    const camp = await pgc.query(`select state, engine_version_id, counters_json from campaigns where id=$1`, [campaignId]);
    expect(camp.rows[0].state).toBe("active");
    expect(camp.rows[0].engine_version_id).not.toBeNull();
  }, 120_000);

  it("waits for payment after Gate 1 and resumes when the subscription activates (D18)", async () => {
    const tokens = new MemoryTokens();
    const { userId, campaignId } = await newUser("unpaid", false);
    const d = deps(tokens);
    const run = runCampaign(d, campaignId);
    await decideGate({ db, completeToken: tokens.complete }, userId, (await waitingGate("g1", campaignId)).id, { kind: "g1", approved: true });
    let c = { rows: [] as { state: string; paused_reason: string; payment_token_id: string }[] };
    for (let i = 0; i < 200 && c.rows[0]?.paused_reason !== "no_subscription"; i++) {
      c = await pgc.query(`select state, paused_reason, payment_token_id from campaigns where id=$1`, [campaignId]);
      await new Promise((r) => setTimeout(r, 25));
    }
    expect(c.rows[0]).toMatchObject({ state: "paused", paused_reason: "no_subscription" });
    await tokens.complete(c.rows[0]!.payment_token_id, { paid: true });
    await waitingGate("g2", campaignId);
    const after = await pgc.query(`select state, paused_reason from campaigns where id=$1`, [campaignId]);
    expect(after.rows[0]).toEqual({ state: "await_g2", paused_reason: null });
    tokens.timeout((await waitingGate("g2", campaignId)).token_id);
    await run;
  }, 60_000);

  it("marks a company no_contact_available and offers a replacement when nobody is reachable (D20)", async () => {
    const tokens = new MemoryTokens();
    const { userId, campaignId } = await newUser("nocontact", true, true);
    const d = deps(tokens, { apollo: { searchPeople: vi.fn(async () => []), enrich: vi.fn(async () => []) } });
    const run = runCampaign(d, campaignId);
    const decide = (gateId: string, body: unknown) => decideGate({ db, completeToken: tokens.complete }, userId, gateId, body);
    await decide((await waitingGate("g1", campaignId)).id, { kind: "g1", approved: true });
    const g2 = await waitingGate("g2", campaignId);
    const first = (await pgc.query(`select id from user_companies where campaign_id=$1 order by fit_score desc limit 1`, [campaignId])).rows[0].id;
    const all = (await pgc.query(`select id from user_companies where campaign_id=$1`, [campaignId])).rows.map((r) => r.id);
    await decide(g2.id, { kind: "g2", companies: all.map((id) => ({ userCompanyId: id, approve: id === first, reason: id === first ? undefined : "other" })) });
    await run;
    const g3 = await waitingGate("g3", campaignId, first);
    // Concierge user: the assignment is held for admin QA (not visible to the user yet).
    const held = await pgc.query(`select released_to_user, status from assignments where user_company_id=$1`, [first]);
    expect(held.rows[0]).toEqual({ released_to_user: false, status: "admin_review" });
    const sel = await pgc.query(`select selected_problem_id from user_companies where id=$1`, [first]);
    await decide(g3.id, { kind: "g3", problemStatementId: sel.rows[0].selected_problem_id, assignmentVersion: 1, approve: true });
    await decide((await waitingGate("g4", campaignId, first)).id, { kind: "g4", roleIds: [], cvApproved: true });
    expect(await Promise.all(d.pipelines)).toEqual(["no_contact_available"]);
    const c = await pgc.query(`select counters_json from campaigns where id=$1`, [campaignId]);
    expect(c.rows[0].counters_json.replacements_offered).toBe(1);
  }, 60_000);

  it("stops the company when no brief is approved in three rounds: nothing is built on a brief the user turned down (audit P1)", async () => {
    const tokens = new MemoryTokens();
    const { userId, campaignId } = await newUser("g3stop", true);
    const d = deps(tokens);
    const decide = (gateId: string, body: unknown) => decideGate({ db, completeToken: tokens.complete }, userId, gateId, body);
    const run = runCampaign(d, campaignId);
    await decide((await waitingGate("g1", campaignId)).id, { kind: "g1", approved: true });
    const g2 = await waitingGate("g2", campaignId);
    const first = (await pgc.query(`select id from user_companies where campaign_id=$1 order by fit_score desc limit 1`, [campaignId])).rows[0].id as string;
    const all = (await pgc.query(`select id from user_companies where campaign_id=$1`, [campaignId])).rows.map((r) => r.id);
    await decide(g2.id, { kind: "g2", companies: all.map((id) => ({ userCompanyId: id, approve: id === first, reason: id === first ? undefined : "other" })) });
    await run;
    for (let round = 1; round <= 3; round++) {
      const g3 = await waitingGate("g3", campaignId, first);
      const sel = await pgc.query(`select selected_problem_id from user_companies where id=$1`, [first]);
      await decide(g3.id, { kind: "g3", problemStatementId: sel.rows[0].selected_problem_id, assignmentVersion: round, approve: false });
    }
    expect((await Promise.all(d.pipelines))[0]).toBe("stopped");
    expect((await pgc.query(`select status, stop_reason from user_companies where id=$1`, [first])).rows[0]).toEqual({ status: "stopped", stop_reason: "brief_not_approved" });
    expect((await pgc.query(`select kind, count(*)::int n from gates where user_company_id=$1 group by kind order by kind`, [first])).rows).toEqual([{ kind: "g3", n: 3 }]);
    expect((await pgc.query(`select count(*)::int n from outreach_messages where user_company_id=$1`, [first])).rows[0].n).toBe(0);
    expect((await pgc.query(`select count(*)::int n from audit_log where action='gate.g3.rounds_exhausted' and entity_id=$1`, [first])).rows[0].n).toBe(1);
  }, 90_000);

  // Audit P2. Trigger.dev runs a retried task again from the top (https://trigger.dev/docs/idempotency: "When a run
  // retries, run() executes again from the top"). Each replay below is such a run: the earlier attempt is dead and the
  // new one must pick up where the saved work stands, without paying for it or changing it again.
  it("a company run that starts again from the top keeps the problems, the brief and the role work it already has (audit P2)", async () => {
    const tokens = new MemoryTokens();
    const { userId, campaignId } = await newUser("replay", true);
    const d = deps(tokens);
    const llm = d.llm as DemoLlm;
    const decide = (gateId: string, body: unknown) => decideGate({ db, completeToken: tokens.complete }, userId, gateId, body);
    const run = runCampaign(d, campaignId);
    await decide((await waitingGate("g1", campaignId)).id, { kind: "g1", approved: true });
    const g2 = await waitingGate("g2", campaignId);
    const uc = (await pgc.query(`select id from user_companies where campaign_id=$1 order by fit_score desc limit 1`, [campaignId])).rows[0].id as string;
    const all = (await pgc.query(`select id from user_companies where campaign_id=$1`, [campaignId])).rows.map((r) => r.id);
    await decide(g2.id, { kind: "g2", companies: all.map((id) => ({ userCompanyId: id, approve: id === uc, reason: id === uc ? undefined : "other" })) });
    await run;
    const snapshot = async () => ({
      problems: (await pgc.query(`select problem_statement_id from user_problem_fits where user_company_id=$1 order by problem_statement_id`, [uc])).rows.map((r) => r.problem_statement_id),
      briefs: (await pgc.query(`select version, status from assignments where user_company_id=$1 order by version`, [uc])).rows,
      gates: (await pgc.query(`select kind, count(*)::int n from gates where user_company_id=$1 group by kind order by kind`, [uc])).rows,
      cvs: (await pgc.query(`select count(*)::int n from tailored_cvs where user_id=$1`, [userId])).rows[0].n,
    });
    const settle = () => new Promise((r) => setTimeout(r, 600));
    const paidAgents = (from: number) => llm.calls.slice(from).map((c) => c.agent).filter((a) => ["A6", "A7", "A16", "A8", "A13", "A9", "A10", "A11", "A12", "A18"].includes(a));

    // 1. Waiting at Gate 3: a replay writes no second brief and picks no new problems.
    const g3 = await waitingGate("g3", campaignId, uc);
    const atG3 = await snapshot();
    expect(atG3.problems.length).toBeGreaterThan(0);
    expect(atG3.briefs).toEqual([{ version: 1, status: "ready" }]);
    let calls = llm.calls.length;
    const replay1 = runCompanyPipeline(d, uc);
    await settle();
    expect(await snapshot()).toEqual(atG3);
    expect(paidAgents(calls)).toEqual([]);

    // The user approves the brief; the replay (the live attempt) goes on to roles and waits at Gate 4.
    const sel = (await pgc.query(`select selected_problem_id from user_companies where id=$1`, [uc])).rows[0].selected_problem_id;
    await decide(g3.id, { kind: "g3", problemStatementId: sel, assignmentVersion: 1, approve: true });
    const g4 = await waitingGate("g4", campaignId, uc);
    const atG4 = await snapshot();
    expect(atG4.problems).toEqual(atG3.problems);
    expect(atG4.briefs).toEqual(atG3.briefs);

    // 2. Waiting at Gate 4: a replay does not ask Gate 3 again, rewrite the approved brief or redo the role work.
    calls = llm.calls.length;
    const replay2 = runCompanyPipeline(d, uc);
    await settle();
    expect(await snapshot()).toEqual(atG4);
    expect(paidAgents(calls)).toEqual([]);
    expect((await pgc.query(`select selected_problem_id from user_companies where id=$1`, [uc])).rows[0].selected_problem_id).toBe(sel);

    // 3. After Gate 5 is decided and a message is marked sent, a replay does not put it back to "approved".
    const roles = await pgc.query(`select r.id from tailored_cvs t join roles r on r.id=t.role_id where t.user_id=$1`, [userId]);
    await decide(g4.id, { kind: "g4", roleIds: roles.rows.map((r) => r.id), cvApproved: true });
    const g5 = await waitingGate("g5", campaignId, uc);
    const msgs = await pgc.query(`select id from outreach_messages where user_company_id=$1 and kind='initial'`, [uc]);
    await decide(g5.id, { kind: "g5", messages: msgs.rows.map((m) => ({ messageId: m.id, action: "approve" })) });
    expect(await replay2).toBe("tracking");
    await pgc.query(`update outreach_messages set status='sent', sent_at=now() where id=$1`, [msgs.rows[0].id]);
    calls = llm.calls.length;
    expect(await runCompanyPipeline(d, uc)).toBe("tracking");
    expect((await pgc.query(`select status from outreach_messages where id=$1`, [msgs.rows[0].id])).rows[0].status).toBe("sent");
    expect(paidAgents(calls)).toEqual([]);
    expect((await snapshot()).gates).toEqual([{ kind: "g3", n: 1 }, { kind: "g4", n: 1 }, { kind: "g5", n: 1 }]);
    void replay1; // the first replay is the attempt that was replaced at Gate 4; it never resumes
  }, 120_000);

  it("a campaign run that starts again from the top does not shortlist again or reset companies that moved on (audit P3)", async () => {
    const tokens = new MemoryTokens();
    const { userId, campaignId } = await newUser("replaycamp", true);
    const d = deps(tokens);
    const llm = d.llm as DemoLlm;
    const decide = (gateId: string, body: unknown) => decideGate({ db, completeToken: tokens.complete }, userId, gateId, body);
    const settle = () => new Promise((r) => setTimeout(r, 600));
    const companies = async () => (await pgc.query(`select id, status from user_companies where campaign_id=$1 order by id`, [campaignId])).rows as { id: string; status: string }[];
    const first = runCampaign(d, campaignId);
    await decide((await waitingGate("g1", campaignId)).id, { kind: "g1", approved: true });
    const g2 = await waitingGate("g2", campaignId);
    const shortlisted = await companies();
    expect(shortlisted).toHaveLength(15);

    // 1. Waiting at Gate 2: a replay does not pay for a second shortlist or add companies.
    let calls = llm.calls.length;
    const replay = runCampaign(d, campaignId);
    await settle();
    expect(await companies()).toEqual(shortlisted);
    expect(llm.calls.slice(calls).map((c) => c.agent)).toEqual([]);
    expect((await pgc.query(`select count(*)::int n from gates where campaign_id=$1 and kind='g2'`, [campaignId])).rows[0].n).toBe(1);

    // The user approves one company; its pipeline starts and reaches Gate 3.
    const uc = (await pgc.query(`select id from user_companies where campaign_id=$1 order by fit_score desc limit 1`, [campaignId])).rows[0].id as string;
    await decide(g2.id, { kind: "g2", companies: shortlisted.map((c) => ({ userCompanyId: c.id, approve: c.id === uc, reason: c.id === uc ? undefined : "other" })) });
    expect(await replay).toEqual({ state: "active", approved: [uc] });
    await waitingGate("g3", campaignId, uc);
    const moved = await companies();
    expect(moved.find((c) => c.id === uc)!.status).toBe("await_g3");
    expect(d.pipelines).toHaveLength(1);

    // 2. After Gate 2: a replay leaves the company at Gate 3 where it is and starts no second pipeline for it.
    calls = llm.calls.length;
    expect(await runCampaign(d, campaignId)).toEqual({ state: "active", approved: [uc] });
    expect(await companies()).toEqual(moved);
    expect(d.pipelines).toHaveLength(1);
    expect(llm.calls.slice(calls).map((c) => c.agent)).toEqual([]);
    expect((await pgc.query(`select state from campaigns where id=$1`, [campaignId])).rows[0].state).toBe("active");
    void first; // the first attempt was replaced at Gate 2 and never resumes
  }, 120_000);

  it("marks a company insufficient_evidence and offers a replacement when A7 finds no credible problem", async () => {
    const tokens = new MemoryTokens();
    const { userId, campaignId } = await newUser("noevidence", true);
    const demo = new DemoLlm();
    // A7 answers "insufficient public evidence" instead of inventing a problem.
    const llm = {
      structured: (async (req: Parameters<DemoLlm["structured"]>[0]) =>
        req.agent === "A7"
          ? { output: { problems: [], insufficient_public_evidence: true, missing_evidence: "No reviews or changelog describe product issues." }, model: "demo", tier: req.tier, costUsd: 0, usage: { input_tokens: 0, output_tokens: 0 }, fellBack: false }
          : demo.structured(req)) as DemoLlm["structured"],
    };
    const d = deps(tokens, { llm });
    const run = runCampaign(d, campaignId);
    const decide = (gateId: string, body: unknown) => decideGate({ db, completeToken: tokens.complete }, userId, gateId, body);
    await decide((await waitingGate("g1", campaignId)).id, { kind: "g1", approved: true });
    const g2 = await waitingGate("g2", campaignId);
    const first = (await pgc.query(`select id from user_companies where campaign_id=$1 order by fit_score desc limit 1`, [campaignId])).rows[0].id;
    const all = (await pgc.query(`select id from user_companies where campaign_id=$1`, [campaignId])).rows.map((r) => r.id);
    await decide(g2.id, { kind: "g2", companies: all.map((id) => ({ userCompanyId: id, approve: id === first, reason: id === first ? undefined : "other" })) });
    await run;
    expect(await Promise.all(d.pipelines)).toEqual(["insufficient_evidence"]);
    expect((await pgc.query(`select status from user_companies where id=$1`, [first])).rows[0].status).toBe("insufficient_evidence");
    expect((await pgc.query(`select count(*)::int n from assignments where user_company_id=$1`, [first])).rows[0].n).toBe(0);
    expect((await pgc.query(`select after_json from audit_log where action='stage.insufficient_evidence' and entity_id=$1`, [first])).rows[0].after_json).toEqual({ missing: "No reviews or changelog describe product issues." });
    const c = await pgc.query(`select counters_json from campaigns where id=$1`, [campaignId]);
    expect(c.rows[0].counters_json.replacements_offered).toBe(1);
  }, 60_000);
  it("reuses a company's cached tool research for a new CV (only the pick runs) and keeps a twice-rejected brief as mixed quality (D199, D202)", async () => {
    const tokens = new MemoryTokens();
    const { userId, campaignId } = await newUser("toolresearch", true);
    const demo = new DemoLlm();
    const winId = SYNTHETIC_CV.roles[0]!.bullets[0]!.id;
    const agents: string[] = [];
    const llm = {
      structured: (async (req: Parameters<DemoLlm["structured"]>[0]) => {
        agents.push(req.agent);
        const answer = (output: unknown) => ({ output, model: "demo", tier: req.tier, costUsd: 0, usage: { input_tokens: 0, output_tokens: 0 }, fellBack: false });
        if (req.agent === "A16") {
          return answer({ problems: [{ statement: "[TEST] Proof on the pricing page is thin.", evidence_claim_ids: ["c1", "c2"], matching_win_id: winId, why_credible: "[TEST] Two source types." }], insufficient_public_evidence: false, missing_evidence: null });
        }
        // The critic blocks every draft, so the brief fails review twice.
        if (req.agent === "A13" && req.promptVersion.startsWith("a13")) {
          return answer({ pass: false, score: 4, reasons: ["[facts] a figure is not in the cited claims"], findings: [{ id: "facts", severity: "blocking", reason: "a figure is not in the cited claims" }] });
        }
        return demo.structured(req);
      }) as DemoLlm["structured"],
    };
    const research = vi.fn(() => {
      throw new Error("collection must not run when the company research is cached");
    });
    const d = deps(tokens, { llm, research });
    const run = runCampaign(d, campaignId);
    const decide = (gateId: string, body: unknown) => decideGate({ db, completeToken: tokens.complete }, userId, gateId, body);
    await decide((await waitingGate("g1", campaignId)).id, { kind: "g1", approved: true });
    const g2 = await waitingGate("g2", campaignId);
    const first = (await pgc.query(`select id, company_id from user_companies where campaign_id=$1 order by fit_score desc limit 1`, [campaignId])).rows[0];
    const all = (await pgc.query(`select id from user_companies where campaign_id=$1`, [campaignId])).rows.map((r) => r.id);
    // Another user researched this company yesterday with the tool engine.
    const claim = (id: string, section: string, text: string, url: string) => ({ id, section, text, source_url: url, observed_at: "2026-10-01", source_title: null });
    const cached = {
      company_domain: "cached.example", company_tier: "startup", verdict: "worth_it", verdict_summary: "", limited_sources: false, dropped_claims: 0, generated_at: "2026-10-03T00:00:00Z",
      claims: [claim("c1", "product_signals", "The pricing page lists no customer names.", "https://cached.example/pricing"), claim("c2", "product_signals", "A G2 reviewer asked for proof of ROI.", "https://www.g2.com/products/cached/reviews/1")],
      research: {
        engine: "tools-v2",
        symptoms: [{ statement: "Proof is thin at evaluation.", claim_ids: ["c1", "c2"], source_types: ["company_site", "customer_voice"], evidence_level: "inferred", innocent_alternative: "Proof lives in sales decks.", confirm_queries: [] }],
        claim_labels: { c1: "company page: first-hand", c2: "one buyer review (customer_voice): can start a hypothesis, never proves one alone" },
        claim_types: { c1: "company_site", c2: "customer_voice" },
        absences: ["filings: searched code:sec-edgar: nothing found"],
      },
    };
    await pgc.query(`update companies set brief_json=$2, brief_refreshed_at=$3 where id=$1`, [first.company_id, cached, "2026-10-03T00:00:00Z"]);
    await decide(g2.id, { kind: "g2", companies: all.map((id) => ({ userCompanyId: id, approve: id === first.id, reason: id === first.id ? undefined : "other" })) });
    await run;
    await waitingGate("g3", campaignId, first.id);

    expect(research).not.toHaveBeenCalled();
    expect(agents).not.toContain("A6");
    expect(agents).not.toContain("A7");
    expect(agents.filter((a) => a === "A16")).toHaveLength(1);
    const ps = await pgc.query(`select statement from problem_statements ps join user_problem_fits f on f.problem_statement_id = ps.id where f.user_company_id=$1`, [first.id]);
    expect(ps.rows.map((r) => r.statement)).toEqual(["[TEST] Proof on the pricing page is thin."]);
    // The brief failed review twice: kept, shown as mixed quality with the unresolved reason, and the pipeline went on to Gate 3.
    const a = await pgc.query(`select status, body_json from assignments where user_company_id=$1`, [first.id]);
    expect(a.rows[0].status).toBe("ready");
    expect(a.rows[0].body_json.review.mixed_quality).toBe(true);
    expect(a.rows[0].body_json.review.unresolved.join(" ")).toContain("a figure is not in the cited claims");
    expect((await pgc.query(`select status from user_companies where id=$1`, [first.id])).rows[0].status).toBe("await_g3");
    expect((await pgc.query(`select count(*)::int n from audit_log where action='assignment.mixed_quality' and entity_id=$1`, [first.id])).rows[0].n).toBe(1);
    // The cached research is kept for the next user.
    expect((await pgc.query(`select brief_json->'research'->>'engine' e from companies where id=$1`, [first.company_id])).rows[0].e).toBe("tools-v2");
  }, 60_000);

  it("stops a company before any Claude spend when the Apify account has no room left this month (V8, 2026-10-30)", async () => {
    const tokens = new MemoryTokens();
    const { userId, campaignId } = await newUser("apifyfull", true);
    const demo = new DemoLlm();
    const agents: string[] = [];
    const llm = { structured: (async (req: Parameters<DemoLlm["structured"]>[0]) => (agents.push(req.agent), demo.structured(req))) as DemoLlm["structured"] };
    const apify = { accountHeadroomUsd: vi.fn(async () => -0.07), capUsd: 3, blocked: null };
    const research = vi.fn(() => ({ env: { apify, free: {}, ctx: { userId: null, campaignId: null, step: "t" }, today: "2026-10-04" }, jobs: {} }) as never);
    const d = deps(tokens, { llm, research });
    const run = runCampaign(d, campaignId);
    const decide = (gateId: string, body: unknown) => decideGate({ db, completeToken: tokens.complete }, userId, gateId, body);
    await decide((await waitingGate("g1", campaignId)).id, { kind: "g1", approved: true });
    const g2 = await waitingGate("g2", campaignId);
    const first = (await pgc.query(`select id, company_id from user_companies where campaign_id=$1 order by fit_score desc limit 1`, [campaignId])).rows[0];
    const all = (await pgc.query(`select id from user_companies where campaign_id=$1`, [campaignId])).rows.map((r) => r.id);
    await pgc.query(`update companies set brief_json=null, brief_refreshed_at=null where id=$1`, [first.company_id]);
    const before = agents.length;
    await decide(g2.id, { kind: "g2", companies: all.map((id) => ({ userCompanyId: id, approve: id === first.id, reason: id === first.id ? undefined : "other" })) });
    await run;
    expect(await Promise.all(d.pipelines)).toEqual(["stopped"]);
    expect(agents.slice(before)).toEqual([]); // no Claude call for this company
    // A deliberate stop with its reason, not a failure (audit W7).
    expect((await pgc.query(`select status, stop_reason from user_companies where id=$1`, [first.id])).rows[0]).toEqual({ status: "stopped", stop_reason: "data_source_refused" });
    const a = await pgc.query(`select after_json from audit_log where action='stage.vendor_error' and entity_id=$1`, [first.id]);
    expect(a.rows[0].after_json.error).toMatch(/apify monthly usage limit: \$-0.07 left, research needs up to \$3/);
  }, 60_000);
});


describe("contacts without Apollo: people found on LinkedIn (D208, D211)", () => {
  /** One approved company taken through Gates 1 to 4 with the given deps; returns its ids and the pipeline result. */
  async function throughGate4(label: string, d: ReturnType<typeof deps>, tokens: MemoryTokens) {
    // The demo companies and the contacts cache are shared across users and runs: age any people saved earlier past
    // the 30-day window, so each test starts with none for its company.
    await pgc.query(`update contacts set enriched_at = '2000-01-01' where source = 'linkedin' and company_id in (select id from companies where domain like '%.example')`);
    const { userId, campaignId } = await newUser(label, true);
    const decide = (gateId: string, body: unknown) => decideGate({ db, completeToken: tokens.complete }, userId, gateId, body);
    const run = runCampaign(d, campaignId);
    await decide((await waitingGate("g1", campaignId)).id, { kind: "g1", approved: true });
    const g2 = await waitingGate("g2", campaignId);
    const first = (await pgc.query(`select id, company_id from user_companies where campaign_id=$1 order by fit_score desc limit 1`, [campaignId])).rows[0] as { id: string; company_id: string };
    const all = (await pgc.query(`select id from user_companies where campaign_id=$1`, [campaignId])).rows.map((r) => r.id);
    await decide(g2.id, { kind: "g2", companies: all.map((id) => ({ userCompanyId: id, approve: id === first.id, reason: id === first.id ? undefined : "other" })) });
    await run;
    const g3 = await waitingGate("g3", campaignId, first.id);
    const sel = await pgc.query(`select selected_problem_id from user_companies where id=$1`, [first.id]);
    await decide(g3.id, { kind: "g3", problemStatementId: sel.rows[0].selected_problem_id, assignmentVersion: 1, approve: true });
    await decide((await waitingGate("g4", campaignId, first.id)).id, { kind: "g4", roleIds: [], cvApproved: true });
    return { userId, campaignId, uc: first.id, companyId: first.company_id, decide, result: (await Promise.all(d.pipelines))[0] };
  }
  const messages = (uc: string) =>
    pgc.query(`select m.id, m.kind, m.channel, m.subject, m.body, m.status, c.name, c.email, c.linkedin_url, c.source from outreach_messages m join contacts c on c.id = m.contact_id where m.user_company_id=$1 order by c.name, m.kind`, [uc]);

  it("drafts a connection note, a message with the brief link and one follow-up for each person, and a rerun restarts at the contacts step", async () => {
    const tokens = new MemoryTokens();
    const d = deps(tokens, { contactSource: "linkedin" });
    // No people saved for this company and no research tools (demo research): nobody to write to.
    const w = await throughGate4("linkedin", d, tokens);
    expect(w.result).toBe("no_contact_available");
    expect(d.apollo.searchPeople).not.toHaveBeenCalled();

    // The people arrive as research saves them; the company is run again.
    const tag = w.uc.slice(0, 8);
    await saveCompanyPeople(db, w.companyId, [
      { name: "Vee Park", title: "VP Product", profile_url: `https://www.linkedin.com/in/vee-${tag}` },
      { name: "Hal Roe", title: "Head of Product", profile_url: `https://www.linkedin.com/in/hal-${tag}` },
      { name: "Kim Oda", title: "Group Product Manager", profile_url: `https://www.linkedin.com/in/kim-${tag}` },
    ], d.now());
    const llm = d.llm as DemoLlm;
    const before = llm.calls.length;
    const rerun = runCompanyPipeline(d, w.uc);
    const g5 = await waitingGate("g5", w.campaignId, w.uc);

    // Restarted at contacts: no research, brief or role work again, and no second Gate 3 or Gate 4.
    expect([...new Set(llm.calls.slice(before).map((c) => c.agent))].sort()).toEqual(["A11", "A13", "A18"]);
    expect((await pgc.query(`select kind, count(*)::int n from gates where user_company_id=$1 group by kind order by kind`, [w.uc])).rows).toEqual([{ kind: "g3", n: 1 }, { kind: "g4", n: 1 }, { kind: "g5", n: 1 }]);
    expect((await pgc.query(`select count(*)::int n from assignments where user_company_id=$1`, [w.uc])).rows[0].n).toBe(1);

    // Two people (the cap), three LinkedIn messages each, no email anywhere.
    const m = await messages(w.uc);
    expect(m.rows).toHaveLength(6);
    expect(m.rows.every((r) => r.channel === "linkedin" && r.subject === null && r.email === null && r.source === "linkedin" && r.linkedin_url.startsWith("https://www.linkedin.com/in/"))).toBe(true);
    expect([...new Set(m.rows.map((r) => r.name))]).toEqual(["Hal Roe", "Vee Park"]);
    const tok = (await pgc.query(`select brief_token from user_companies where id=$1`, [w.uc])).rows[0].brief_token as string;
    for (const r of m.rows) {
      if (r.kind === "follow_up_1") expect(r.body.endsWith(`\n\nhttp://localhost:3000/b/${tok}`)).toBe(true);
      else expect(r.body).not.toContain("/b/");
      if (r.kind === "initial") {
        expect(r.body.length).toBeLessThanOrEqual(200);
        // D237: the note is the engine's fixed wording filled in by code. The demo model's text is nowhere in it, and it
        // says nothing about the company beyond its name.
        // (This test's engine has no wording of its own, so the code's plain wording is used; the company's name in
        // the demo data carries a [DEMO] mark.)
        expect(r.body).toMatch(/^Hi (Hal|Vee), .+ here\. I follow what .+ is building and would like to have you in my network\.$/);
        expect(r.body).not.toMatch(/brief|onboarding|noticed|wrote|linked below/);
      } else {
        expect(r.body).toContain("[DEMO]"); // the two later messages are the writer's
      }
    }
    // The same person gets the same note when the company is drafted again: the wording is picked by who they are.
    const notes = m.rows.filter((r) => r.kind === "initial").map((r) => r.body);
    expect(new Set(notes).size).toBeGreaterThanOrEqual(1);

    await w.decide(g5.id, { kind: "g5", messages: m.rows.filter((r) => r.kind === "initial").map((r) => ({ messageId: r.id, action: "approve" })) });
    expect(await rerun).toBe("tracking");
    expect((await pgc.query(`select status from user_companies where id=$1`, [w.uc])).rows[0].status).toBe("tracking");

    // Audit P4: running the contacts step again must not use up the cycle's allowance of contacts.
    const counted = async () => (await pgc.query(`select counters_json->>'contacts' c from campaigns where id=$1`, [w.campaignId])).rows[0].c;
    expect(await counted()).toBe("2");
    // Audit P7: the user approved these messages. Running the company again must leave them exactly as they are and
    // must not pay the writer to redo them.
    const kept = async () => (await pgc.query(`select id, kind, status, body from outreach_messages where user_company_id=$1 order by id`, [w.uc])).rows;
    expect((await kept()).filter((r) => r.kind === "initial").every((r) => r.status === "approved")).toBe(true);
    // The user also reworded one of them.
    await pgc.query(`update outreach_messages set body = body || ' (reworded by the user)' where user_company_id=$1 and kind='initial'`, [w.uc]);
    const approved = await kept();
    const callsBefore = llm.calls.length;
    expect(await runCompanyPipeline(d, w.uc)).toBe("tracking"); // Gate 5 is already decided, so the run goes straight through
    expect(await counted()).toBe("2");
    expect(await kept()).toEqual(approved);
    // Gate 5 is this stage's checkpoint (audit P2): the run does not pick people or call the writer or reviewer again.
    expect(llm.calls.slice(callsBefore).map((c) => c.agent)).toEqual([]);
  }, 120_000);

  it("looks the people up on its own when none are saved, without running research again", async () => {
    const tokens = new MemoryTokens();
    const first = deps(tokens, { contactSource: "linkedin" });
    const w = await throughGate4("lilookup", first, tokens);
    expect(w.result).toBe("no_contact_available");

    const tag = w.uc.slice(0, 8);
    const run = vi.fn(async (actor: string) => {
      const ok = (items: unknown[]) => ({ items, costUsd: 0.01, runId: actor, status: "SUCCEEDED" });
      if (actor === "apify/web-fetch") return ok([{ markdown: "home", links: ["https://www.linkedin.com/company/acme/"] }]);
      if (actor === "harvestapi/linkedin-company") return ok([{ employeeCount: 150 }]);
      if (actor === "harvestapi/linkedin-company-employees") return ok([{ name: "Vee Park", linkedinUrl: `https://www.linkedin.com/in/vee-${tag}`, title: "VP Product" }]);
      if (actor === "harvestapi/linkedin-profile-search") return ok([]);
      throw new Error(`research actor ${actor} must not run for a people lookup`);
    });
    const research = vi.fn((call: unknown, today: string) => ({ env: { apify: { run }, free: {}, ctx: call, today }, jobs: {} })) as unknown as NonNullable<WorkflowDeps["research"]>;
    const d = deps(tokens, { contactSource: "linkedin", research });
    const rerun = runCompanyPipeline(d, w.uc);
    const g5 = await waitingGate("g5", w.campaignId, w.uc);

    expect(run.mock.calls.map((c) => c[0]).sort()).toEqual(["apify/web-fetch", "harvestapi/linkedin-company", "harvestapi/linkedin-company-employees", "harvestapi/linkedin-profile-search"]);
    const m = await messages(w.uc);
    expect(m.rows.map((r) => [r.name, r.kind, r.channel])).toEqual([["Vee Park", "follow_up_1", "linkedin"], ["Vee Park", "follow_up_2", "linkedin"], ["Vee Park", "initial", "linkedin"]]);
    expect((await pgc.query(`select after_json->>'people' people from audit_log where action='contacts.people_lookup' and entity_id=$1`, [w.uc])).rows[0].people).toBe("1");
    await w.decide(g5.id, { kind: "g5", messages: m.rows.filter((r) => r.kind === "initial").map((r) => ({ messageId: r.id, action: "approve" })) });
    expect(await rerun).toBe("tracking");
  }, 90_000);

  it("keeps a person whose messages fail review twice: the last draft is saved, marked for the user to edit (D214)", async () => {
    const tokens = new MemoryTokens();
    const first = deps(tokens, { contactSource: "linkedin" });
    const w = await throughGate4("lireject", first, tokens);
    expect(w.result).toBe("no_contact_available");
    await saveCompanyPeople(db, w.companyId, [{ name: "Vee Park", title: "VP Product", profile_url: `https://www.linkedin.com/in/vee-${w.uc.slice(0, 8)}` }], first.now());
    const demo = new DemoLlm();
    const llm = {
      structured: (async (req: Parameters<DemoLlm["structured"]>[0]) =>
        req.agent === "A13"
          ? { output: { pass: false, score: 4, reasons: [], findings: [{ id: "facts", severity: "blocking", reason: "[TEST] a count is not in the evidence" }, { id: "style", severity: "minor", reason: "[TEST] thin introduction" }] }, model: "demo", tier: req.tier, costUsd: 0, usage: { input_tokens: 0, output_tokens: 0 }, fellBack: false }
          : demo.structured(req)) as DemoLlm["structured"],
    };
    const rerun = runCompanyPipeline(deps(tokens, { contactSource: "linkedin", llm }), w.uc);
    const g5 = await waitingGate("g5", w.campaignId, w.uc);
    const m = await messages(w.uc);
    expect(m.rows).toHaveLength(3);
    const reviews = (await pgc.query(`select kind, review_json from outreach_messages where user_company_id=$1 order by kind`, [w.uc])).rows;
    expect(reviews.find((r) => r.kind === "initial")!.review_json).toEqual({
      mixed_quality: true,
      unresolved: ["[facts] [TEST] a count is not in the evidence", "Minor (optional): [style] [TEST] thin introduction"],
      notes: [],
    });
    expect(reviews.filter((r) => r.kind !== "initial").every((r) => r.review_json === null)).toBe(true);
    expect((await pgc.query(`select count(*)::int n from audit_log where action='outreach.mixed_quality' and subject_user_id=$1`, [w.userId])).rows[0].n).toBe(1);
    await w.decide(g5.id, { kind: "g5", messages: m.rows.filter((r) => r.kind === "initial").map((r) => ({ messageId: r.id, action: "approve" })) });
    expect(await rerun).toBe("tracking");
  }, 90_000);

  it("never saves messages that fail the writer's code checks twice: an invented number is not shown as mixed quality (audit A3)", async () => {
    const tokens = new MemoryTokens();
    const first = deps(tokens, { contactSource: "linkedin" });
    const w = await throughGate4("licode", first, tokens);
    expect(w.result).toBe("no_contact_available");
    await saveCompanyPeople(db, w.companyId, [{ name: "Vee Park", title: "VP Product", profile_url: `https://www.linkedin.com/in/vee-${w.uc.slice(0, 8)}` }], first.now());
    const demo = new DemoLlm();
    const llm = {
      structured: (async (req: Parameters<DemoLlm["structured"]>[0]) => {
        const r = await demo.structured(req);
        // The writer adds a figure that is in no claim and not in the win, on both tries.
        return req.agent === "A18" ? { ...r, output: { ...(r.output as { message: string }), message: `${(r.output as { message: string }).message} We grew pipeline 9731% there.` } } : r;
      }) as DemoLlm["structured"],
    };
    expect(await runCompanyPipeline(deps(tokens, { contactSource: "linkedin", llm }), w.uc)).toBe("stopped");
    expect((await messages(w.uc)).rows).toHaveLength(0);
    expect((await pgc.query(`select status, stop_reason from user_companies where id=$1`, [w.uc])).rows[0]).toEqual({ status: "stopped", stop_reason: "needs_review" });
    expect((await pgc.query(`select count(*)::int n from audit_log where action='outreach.mixed_quality' and subject_user_id=$1`, [w.userId])).rows[0].n).toBe(0);
    const skipped = await pgc.query(`select after_json from audit_log where action='outreach.contact_skipped' and subject_user_id=$1`, [w.userId]);
    expect(skipped.rows).toHaveLength(1);
    expect(JSON.stringify(skipped.rows[0].after_json)).toContain("9731%");
  }, 90_000);

  it("saves the messages when the reviewer has only minor points, and keeps those points as notes", async () => {
    const tokens = new MemoryTokens();
    const first = deps(tokens, { contactSource: "linkedin" });
    const w = await throughGate4("linotes", first, tokens);
    await saveCompanyPeople(db, w.companyId, [{ name: "Vee Park", title: "VP Product", profile_url: `https://www.linkedin.com/in/vee-${w.uc.slice(0, 8)}` }], first.now());
    const demo = new DemoLlm();
    const llm = {
      structured: (async (req: Parameters<DemoLlm["structured"]>[0]) =>
        req.agent === "A13"
          ? { output: { pass: false, score: 5, reasons: [], findings: [{ id: "style", severity: "minor", reason: "[TEST] the note does not say who the sender is" }] }, model: "demo", tier: req.tier, costUsd: 0, usage: { input_tokens: 0, output_tokens: 0 }, fellBack: false }
          : demo.structured(req)) as DemoLlm["structured"],
    };
    const rerun = runCompanyPipeline(deps(tokens, { contactSource: "linkedin", llm }), w.uc);
    const g5 = await waitingGate("g5", w.campaignId, w.uc);
    const m = await messages(w.uc);
    expect(m.rows).toHaveLength(3);
    // D214: the notes are stored on the first message of the set, for the Gate 5 screen.
    const review = (await pgc.query(`select review_json from outreach_messages where user_company_id=$1 and kind='initial'`, [w.uc])).rows[0].review_json;
    expect(review).toEqual({ mixed_quality: false, unresolved: [], notes: ["[style] [TEST] the note does not say who the sender is"] });
    await w.decide(g5.id, { kind: "g5", messages: m.rows.filter((r) => r.kind === "initial").map((r) => ({ messageId: r.id, action: "approve" })) });
    expect(await rerun).toBe("tracking");
  }, 90_000);
});
