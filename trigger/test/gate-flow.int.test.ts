// Exit check (BUILD_PLAN Phase 0): a workflow pauses at a gate, the API completes it, the workflow resumes.
// Real local database and the real decision service; the token runtime is an in-memory stand-in for
// Trigger.dev waitpoints (live run: NEEDS-KEY TRIGGER_SECRET_KEY, task trigger/src/tasks/gate-demo.ts).
import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Db } from "@app/integrations/db";
import type { Database } from "@app/schemas";
import { decideGate } from "../../apps/web/lib/gates";
import { connect, createUser, localKeys } from "../../supabase/tests/helpers";
import { gate, GateScopeError, type TokenRuntime } from "../src/gate";
import { supabaseGateStore } from "../src/stores";

class MemoryTokens implements TokenRuntime {
  private waiters = new Map<string, (r: { ok: true; output: unknown } | { ok: false }) => void>();
  private ids = new Map<string, string>();
  created: string[] = [];
  async createToken(opts: { idempotencyKey: string }) {
    let id = this.ids.get(opts.idempotencyKey);
    if (!id) {
      id = `waitpoint_${Math.random().toString(36).slice(2)}`;
      this.ids.set(opts.idempotencyKey, id);
      this.created.push(id);
    }
    return { id };
  }
  waitForToken(tokenId: string) {
    return new Promise<{ ok: true; output: unknown } | { ok: false }>((resolve) => this.waiters.set(tokenId, resolve));
  }
  complete = async (tokenId: string, output: unknown) => {
    const w = this.waiters.get(tokenId);
    if (!w) throw new Error("token not waiting");
    this.waiters.delete(tokenId);
    w({ ok: true, output });
  };
  timeout(tokenId: string) {
    this.waiters.get(tokenId)?.({ ok: false });
  }
}

let pgc: pg.Client;
let db: Db;
let userA: string;
let userB: string;

async function newCampaign(): Promise<string> {
  // One open cycle per user (campaigns_one_open_per_user, audit W2): the earlier test's cycle is closed first.
  await pgc.query(`update campaigns set state = 'closed' where user_id = $1 and state <> 'closed'`, [userA]);
  const r = await pgc.query(`insert into campaigns (user_id, state) values ($1, 'onboarding') returning id`, [userA]);
  return r.rows[0].id;
}
async function waitingGate(campaignId: string): Promise<{ id: string; token_id: string }> {
  for (let i = 0; i < 50; i++) {
    const r = await pgc.query(`select id, token_id from gates where campaign_id = $1 and status = 'waiting'`, [campaignId]);
    if (r.rows[0]) return r.rows[0];
    await new Promise((res) => setTimeout(res, 20));
  }
  throw new Error("gate never opened");
}

async function shortlistDecision(campaignId: string) {
  const co = (await pgc.query(`insert into companies (domain, name) values ($1, 'Acme') returning id`, [`gate-${campaignId}.test`])).rows[0].id;
  const uc = (await pgc.query(`insert into user_companies (campaign_id, company_id, status) values ($1, $2, 'proposed') returning id`, [campaignId, co])).rows[0].id;
  return { kind: "g2" as const, companies: [{ userCompanyId: uc, approve: true }] };
}

beforeAll(async () => {
  pgc = await connect();
  const keys = localKeys();
  db = createClient<Database>(keys.apiUrl, keys.secretKey, { auth: { persistSession: false } });
  userA = await createUser(pgc, "gate-a");
  userB = await createUser(pgc, "gate-b");
});
afterAll(async () => {
  await pgc.query(`delete from auth.users where id = any($1)`, [[userA, userB]]);
  await pgc.query(`delete from companies where domain like 'gate-%.test'`);
  await pgc.end();
});

describe("gate pause and resume", () => {
  it("pauses at Gate 1, the decision API completes it, the workflow resumes with the decision", async () => {
    const tokens = new MemoryTokens();
    const campaignId = await newCampaign();
    const notified: string[] = [];
    const run = gate(
      { tokens, store: supabaseGateStore(db), notify: { gateReady: async (i) => void notified.push(i.kind) } },
      { campaignId, kind: "g1", userCompanyId: null },
    );
    const g = await waitingGate(campaignId);
    for (let i = 0; i < 50 && notified.length === 0; i++) await new Promise((r) => setTimeout(r, 10));
    expect(notified).toEqual(["g1"]);

    // Another user cannot decide it, and the response does not reveal that it exists.
    const other = await decideGate({ db, completeToken: tokens.complete }, userB, g.id, { kind: "g1", approved: true });
    expect(other.status).toBe(404);

    const res = await decideGate({ db, completeToken: tokens.complete }, userA, g.id, { kind: "g1", approved: true });
    expect(res.status).toBe(200);
    await expect(run).resolves.toEqual({ kind: "g1", approved: true });

    const row = await pgc.query(`select status, decision_json from gates where id = $1`, [g.id]);
    expect(row.rows[0]).toMatchObject({ status: "decided", decision_json: { kind: "g1", approved: true } });
    const audit = await pgc.query(`select action from audit_log where entity_id = $1`, [g.id]);
    expect(audit.rows).toEqual([{ action: "gate.decided" }]);

    // A second submit is rejected.
    const again = await decideGate({ db, completeToken: tokens.complete }, userA, g.id, { kind: "g1", approved: true });
    expect(again.status).toBe(409);
  });

  it("rejects a decision of the wrong kind or with foreign ids", async () => {
    const tokens = new MemoryTokens();
    const campaignId = await newCampaign();
    const run = gate({ tokens, store: supabaseGateStore(db), notify: { gateReady: async () => {} } }, { campaignId, kind: "g2", userCompanyId: null });
    const g = await waitingGate(campaignId);
    const wrongKind = await decideGate({ db, completeToken: tokens.complete }, userA, g.id, { kind: "g1", approved: true });
    expect(wrongKind.status).toBe(400);
    const foreign = await decideGate({ db, completeToken: tokens.complete }, userA, g.id, {
      kind: "g2",
      companies: [{ userCompanyId: "00000000-0000-4000-8000-000000000000", approve: true }],
    });
    expect(foreign.status).toBe(400);
    tokens.timeout(g.token_id);
    await run;
  });

  it("puts the gate back to waiting when the workflow cannot be resumed", async () => {
    const tokens = new MemoryTokens();
    const campaignId = await newCampaign();
    const run = gate({ tokens, store: supabaseGateStore(db), notify: { gateReady: async () => {} } }, { campaignId, kind: "g1", userCompanyId: null });
    const g = await waitingGate(campaignId);
    const reported: unknown[] = [];
    const res = await decideGate(
      { db, completeToken: async () => { throw new Error("trigger down"); }, report: (e) => reported.push(e) },
      userA,
      g.id,
      { kind: "g1", approved: true },
    );
    expect(res.status).toBe(502);
    // Audit O8: the error is turned into an answer for the user, and it is still reported.
    expect(reported).toHaveLength(1);
    expect((reported[0] as Error).message).toBe("trigger down");
    const row = await pgc.query(`select status from gates where id = $1`, [g.id]);
    expect(row.rows[0].status).toBe("waiting");
    tokens.timeout(g.token_id);
    await run;
  });

  it("refuses Gates 2 to 5 without an active subscription, but lets an admin decide (D145)", async () => {
    const tokens = new MemoryTokens();
    const campaignId = await newCampaign();
    const run = gate({ tokens, store: supabaseGateStore(db), notify: { gateReady: async () => {} } }, { campaignId, kind: "g2", userCompanyId: null });
    const g = await waitingGate(campaignId);
    const d = await shortlistDecision(campaignId);
    const refused = await decideGate({ db, completeToken: tokens.complete }, userA, g.id, d);
    expect(refused).toEqual({ status: 402, body: { error: "Your subscription has ended. Restart it to continue; your drafts are kept." } });
    expect((await pgc.query(`select status from gates where id = $1`, [g.id])).rows[0].status).toBe("waiting");
    const admin = await decideGate({ db, completeToken: tokens.complete }, userA, g.id, d, userB);
    expect(admin.status).toBe(200);
    await expect(run).resolves.toMatchObject({ kind: "g2" });
  });

  it("lets a subscriber decide Gate 2 (D145)", async () => {
    const tokens = new MemoryTokens();
    const campaignId = await newCampaign();
    await pgc.query(`insert into subscriptions (user_id, status, current_period_end) values ($1, 'active', now() + interval '30 days')`, [userA]);
    try {
      const run = gate({ tokens, store: supabaseGateStore(db), notify: { gateReady: async () => {} } }, { campaignId, kind: "g2", userCompanyId: null });
      const g = await waitingGate(campaignId);
      expect((await decideGate({ db, completeToken: tokens.complete }, userA, g.id, await shortlistDecision(campaignId))).status).toBe(200);
      await run;
    } finally {
      await pgc.query(`delete from subscriptions where user_id = $1`, [userA]);
    }
  });

  it("still pauses the campaign if an old token with a timeout expires (tokens made before D145)", async () => {
    const tokens = new MemoryTokens();
    const campaignId = await newCampaign();
    const run = gate({ tokens, store: supabaseGateStore(db), notify: { gateReady: async () => {} } }, { campaignId, kind: "g1", userCompanyId: null });
    const g = await waitingGate(campaignId);
    tokens.timeout(g.token_id);
    await expect(run).resolves.toBeNull();
    const c = await pgc.query(`select state, paused_reason, resume_state from campaigns where id = $1`, [campaignId]);
    expect(c.rows[0]).toEqual({ state: "paused", paused_reason: "gate_timeout", resume_state: "onboarding" });
    const row = await pgc.query(`select status from gates where id = $1`, [g.id]);
    expect(row.rows[0].status).toBe("timed_out");
  });

  it("reuses the same token when a run retries (idempotency key)", async () => {
    const tokens = new MemoryTokens();
    const campaignId = await newCampaign();
    const deps = { tokens, store: supabaseGateStore(db), notify: { gateReady: async () => {} } };
    const first = gate(deps, { campaignId, kind: "g1", userCompanyId: null });
    const g = await waitingGate(campaignId);
    const retry = gate(deps, { campaignId, kind: "g1", userCompanyId: null });
    await new Promise((r) => setTimeout(r, 100));
    expect(tokens.created).toHaveLength(1);
    const n = await pgc.query(`select count(*)::int as n from gates where campaign_id = $1`, [campaignId]);
    expect(n.rows[0].n).toBe(1);
    // Both waiters share one token; the in-memory runtime resolves the latest waiter, so end both explicitly.
    tokens.timeout(g.token_id);
    await Promise.race([first, retry]);
  });

  // Audit P2, P5: a new run of the same campaign (an admin resume, not a retry of the same run) has a token runtime
  // that may not know the old key. The decision is in the gates table, and that is where it is read from.
  it("returns a decided gate's stored decision to a new run, without opening or notifying again", async () => {
    const campaignId = await newCampaign();
    const notified: string[] = [];
    const notify = { gateReady: async (i: { kind: string }) => void notified.push(i.kind) };
    const first = new MemoryTokens();
    const run = gate({ tokens: first, store: supabaseGateStore(db), notify }, { campaignId, kind: "g1", userCompanyId: null });
    const g = await waitingGate(campaignId);
    await decideGate({ db, completeToken: first.complete }, userA, g.id, { kind: "g1", approved: true });
    expect(await run).toEqual({ kind: "g1", approved: true });

    const fresh = new MemoryTokens(); // a runtime that has never seen this gate's key
    const again = await gate({ tokens: fresh, store: supabaseGateStore(db), notify }, { campaignId, kind: "g1", userCompanyId: null });
    expect(again).toEqual({ kind: "g1", approved: true });
    expect(fresh.created).toEqual([]);
    expect(notified).toEqual(["g1"]);
    expect((await pgc.query(`select count(*)::int as n from gates where campaign_id = $1`, [campaignId])).rows[0].n).toBe(1);
  });

  it("refuses a company gate without a user_company and a campaign gate with one (D16)", async () => {
    const deps = { tokens: new MemoryTokens(), store: supabaseGateStore(db), notify: { gateReady: async () => {} } };
    await expect(gate(deps, { campaignId: "c", kind: "g3", userCompanyId: null })).rejects.toBeInstanceOf(GateScopeError);
    await expect(gate(deps, { campaignId: "c", kind: "g2", userCompanyId: "uc" })).rejects.toBeInstanceOf(GateScopeError);
  });
});
