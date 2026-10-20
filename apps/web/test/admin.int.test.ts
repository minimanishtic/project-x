import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../../supabase/tests/helpers";
import { adminDecideGate, adminEditMessage, adminRelease, campaignCost } from "../lib/admin";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let admin: string, user: string, campaignId: string, ucId: string, msgId: string, gateId: string;
const tag = Date.now().toString(36);

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  admin = await createUser(pgc, "admin");
  user = await createUser(pgc, "user");
  await pgc.query(`update profiles set role='admin' where user_id=$1`, [admin]);
  campaignId = (await pgc.query(`insert into campaigns (user_id, state) values ($1,'onboarding') returning id`, [user])).rows[0].id;
  const company = (await pgc.query(`insert into companies (domain, name) values ($1,'Acme') returning id`, [`admin-${tag}.test`])).rows[0].id;
  ucId = (await pgc.query(`insert into user_companies (campaign_id, company_id, status) values ($1,$2,'await_g5') returning id`, [campaignId, company])).rows[0].id;
  const contact = (await pgc.query(`insert into contacts (company_id, name, title) values ($1,'Ann','VP Product') returning id`, [company])).rows[0].id;
  await pgc.query(`insert into assignments (user_company_id, template_id, body_json, prompt_version, status) values ($1,'t','{}','v1','admin_review')`, [ucId]);
  msgId = (await pgc.query(`insert into outreach_messages (user_company_id, contact_id, kind, subject, body, status) values ($1,$2,'initial','S','Body','admin_review') returning id`, [ucId, contact])).rows[0].id;
  gateId = (await pgc.query(`insert into gates (campaign_id, kind, token_id) values ($1,'g1',$2) returning id`, [campaignId, `tok-admin-${tag}`])).rows[0].id;
  await pgc.query(`insert into usage_ledger (user_id, campaign_id, step, vendor, cost_usd, is_fixture) values ($1,$2,'s','anthropic',0.40,false),($1,$2,'s','apollo',0.06,false),($1,$2,'s','anthropic',9,true)`, [user, campaignId]);
});
afterAll(async () => {
  await pgc.query(`delete from auth.users where id = any($1)`, [[admin, user]]);
  await pgc.query(`delete from companies where domain = $1`, [`admin-${tag}.test`]);
  await pgc.end();
});

describe("admin console service", () => {
  it("decides a gate on the user's behalf and audits the admin as actor", async () => {
    const completeToken = vi.fn(async () => {});
    const r = await adminDecideGate({ db, completeToken }, admin, gateId, { kind: "g1", approved: true });
    expect(r.status).toBe(200);
    const a = await pgc.query(`select actor_id, subject_user_id, action from audit_log where entity_id=$1`, [gateId]);
    expect(a.rows[0]).toEqual({ actor_id: admin, subject_user_id: user, action: "gate.decided_by_admin" });
  });

  it("edits a held draft with before/after in the audit log, then releases drafts to the user", async () => {
    await adminEditMessage(db, admin, msgId, { body: "Better body" });
    const a = await pgc.query(`select before_json, after_json from audit_log where entity_id=$1 and action='outreach.admin_edit'`, [msgId]);
    expect(a.rows[0].before_json.body).toBe("Body");
    expect(a.rows[0].after_json.body).toBe("Better body");
    const held = (await pgc.query(`insert into gates (campaign_id, user_company_id, kind, token_id) values ($1,$2,'g5',$3) returning id`, [campaignId, ucId, `tok-held-${tag}`])).rows[0].id;
    const counts = await adminRelease(db, admin, ucId);
    expect(counts).toMatchObject({ assignments: 1, messages: 1, readyGateIds: [held] });
    expect((await pgc.query(`select ready_at from gates where id=$1`, [held])).rows[0].ready_at).not.toBeNull();
    // A second release finds nothing newly ready, so no second "ready" email is started.
    expect((await adminRelease(db, admin, ucId)).readyGateIds).toEqual([]);
    const m = await pgc.query(`select released_to_user, status from outreach_messages where id=$1`, [msgId]);
    expect(m.rows[0]).toEqual({ released_to_user: true, status: "draft" });
  });

  it("reports live cost per campaign by vendor, excluding fixtures", async () => {
    const c = await campaignCost(db, campaignId);
    expect(c.total).toBeCloseTo(0.46);
    expect(c.byVendor).toEqual({ anthropic: 0.4, apollo: 0.06 });
    expect(c.fixtureCalls).toBe(1);
  });
});
