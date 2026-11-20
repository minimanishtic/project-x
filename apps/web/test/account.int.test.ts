import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../../supabase/tests/helpers";
import { processDeletions } from "../../../trigger/src/deletion";
import { exportData, isRecentAuth, requestDeletion } from "../lib/account";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let userId: string, paidUser: string, rzpUser: string, campaignId: string, ucId: string;
const tag = Date.now().toString(36);

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  userId = await createUser(pgc, "del");
  paidUser = await createUser(pgc, "paid");
  campaignId = (await pgc.query(`insert into campaigns (user_id, state) values ($1,'active') returning id`, [userId])).rows[0].id;
  const company = (await pgc.query(`insert into companies (domain, name) values ($1,'Acme') returning id`, [`acct-${tag}.test`])).rows[0].id;
  ucId = (await pgc.query(`insert into user_companies (campaign_id, company_id, status) values ($1,$2,'drafting') returning id`, [campaignId, company])).rows[0].id;
  const contact = (await pgc.query(`insert into contacts (company_id, name, title, email) values ($1,'Ann','VP',$2) returning id`, [company, `ann-${tag}@acme.test`])).rows[0].id;
  await pgc.query(`insert into outreach_messages (user_company_id, contact_id, kind, body, status, released_to_user) values ($1,$2,'initial','hello','draft',true)`, [ucId, contact]);
  await db.storage.from("cvs").upload(`${userId}/cv.pdf`, new Uint8Array([37, 80, 68, 70]), { contentType: "application/pdf" });
  await db.storage.from("generated").upload(`${userId}/assignments/x/v1.pdf`, new Uint8Array([37, 80, 68, 70]), { contentType: "application/pdf" });
  await pgc.query(`insert into subscriptions (user_id, status, stripe_subscription_id) values ($1,'active',$2)`, [paidUser, `sub_${tag}`]);
});
afterAll(async () => {
  await pgc.query(`delete from auth.users where id = any($1)`, [[userId, paidUser]]);
  await pgc.query(`delete from companies where domain=$1`, [`acct-${tag}.test`]);
  await pgc.query(`delete from agent_runs where input_hash=$1 or (input_hash='h' and agent='A1' and prompt_version='a1-v2' and user_id is null)`, [`del-${tag}`]);
  await pgc.end();
});

describe("export and deletion (3.7)", () => {
  it("requires a sign-in within 15 minutes", () => {
    const now = new Date("2026-10-05T12:00:00Z");
    expect(isRecentAuth(now.getTime() / 1000 - 60, now)).toBe(true);
    expect(isRecentAuth(now.getTime() / 1000 - 20 * 60, now)).toBe(false);
    expect(isRecentAuth(undefined, now)).toBe(false);
  });

  it("exports the user's data without contact emails before Gate 5", async () => {
    const out = await exportData(db, userId);
    expect((out.campaigns as unknown[]).length).toBe(1);
    const msg = (out.outreach as { contact: { email: string | null } }[])[0]!;
    expect(msg.contact.email).toBeNull();
    expect(JSON.stringify(out)).not.toContain(`ann-${tag}@acme.test`);
  });

  it("stops all work on request, then the job deletes files, the auth user and every owned row", async () => {
    // Audit D2: what used to outlive the account. The parsed CV in an agent run, draft text in the audit trail, and
    // (the other way round) the record that a person was already written to, which other users' searches rely on.
    const contactId = (await pgc.query(`select id from contacts where email=$1`, [`ann-${tag}@acme.test`])).rows[0].id;
    const companyId = (await pgc.query(`select id from companies where domain=$1`, [`acct-${tag}.test`])).rows[0].id;
    await pgc.query(`insert into agent_runs (user_id, campaign_id, agent, prompt_version, input_hash, output_json) values ($1,$2,'A1','a1-v2',$4,$3)`, [userId, campaignId, { name: "Del Etable", roles: [{ employer: "Secret Corp" }] }, `del-${tag}`]);
    await pgc.query(`insert into audit_log (subject_user_id, action, entity, entity_id, before_json, after_json) values ($1,'outreach.contact_skipped','contacts',$2,$3,$4)`, [userId, contactId, { body: "old private draft" }, { draft: { message: "Hi Ann, I am Del Etable from Secret Corp" } }]);
    await pgc.query(`insert into contact_touches (contact_id, user_id, company_id, touched_at) values ($1,$2,$3, now())`, [contactId, userId, companyId]);

    await requestDeletion(db, userId);
    const c = await pgc.query(`select state from campaigns where id=$1`, [campaignId]);
    expect(c.rows[0].state).toBe("closed");
    const m = await pgc.query(`select status from outreach_messages where user_company_id=$1`, [ucId]);
    expect(m.rows[0].status).toBe("cancelled");

    const res = await processDeletions({ db }, new Date(Date.now() + 1000));
    expect(res.deleted).toContain(userId);
    expect((await pgc.query(`select count(*)::int n from auth.users where id=$1`, [userId])).rows[0].n).toBe(0);
    expect((await pgc.query(`select count(*)::int n from campaigns where user_id=$1`, [userId])).rows[0].n).toBe(0);
    const files = await pgc.query(`select count(*)::int n from storage.objects where name like $1`, [`${userId}/%`]);
    expect(files.rows[0].n).toBe(0);
    const audit = await pgc.query(`select after_json from audit_log where action='account.deleted' and entity_id=$1`, [userId]);
    expect(audit.rows[0].after_json.files_removed).toBe(2);

    // Audit D2: nothing personal is left behind in rows that outlive the account.
    const runs = await pgc.query(`select user_id, output_json from agent_runs where input_hash=$1`, [`del-${tag}`]);
    expect(runs.rows).toEqual([{ user_id: null, output_json: null }]);
    expect(JSON.stringify((await pgc.query(`select before_json, after_json from audit_log where entity_id=$1 and action='outreach.contact_skipped'`, [contactId])).rows)).not.toMatch(/Del Etable|Secret Corp|private draft/);
    const kept = await pgc.query(`select action, before_json, after_json from audit_log where entity_id=$1 and action='outreach.contact_skipped'`, [contactId]);
    expect(kept.rows[0]).toEqual({ action: "outreach.contact_skipped", before_json: null, after_json: { removed: "account deleted" } });
    // The record that this person was written to stays, without the user, so another user is not sent to them the same week.
    expect((await pgc.query(`select user_id from contact_touches where contact_id=$1`, [contactId])).rows).toEqual([{ user_id: null }]);
    expect(audit.rows[0].after_json).toMatchObject({ agent_runs_cleared: 1, audit_rows_cleared: expect.any(Number) });
  });

  // Audit P10: storage errors were ignored and files were listed without paging, so a CV could outlive the account.
  it("does not delete the account when its files cannot be removed; the request stays pending for the next run", async () => {
    const stuck = await createUser(pgc, "delstuck");
    await db.storage.from("cvs").upload(`${stuck}/cv.pdf`, new Uint8Array([37, 80, 68, 70]), { contentType: "application/pdf" });
    await requestDeletion(db, stuck);
    const real = db.storage.from.bind(db.storage);
    const failing = { ...db, auth: db.auth, from: db.from.bind(db), rpc: db.rpc.bind(db), storage: { from: (bucket: string) => ({ ...real(bucket), list: real(bucket).list.bind(real(bucket)), remove: async () => ({ data: null, error: { message: "storage unavailable" } }) }) } } as unknown as typeof db;
    const res = await processDeletions({ db: failing }, new Date(Date.now() + 1000));
    expect(res.failed).toEqual([{ userId: stuck, error: expect.stringMatching(/remove files in cvs: storage unavailable/) }]);
    expect((await pgc.query(`select count(*)::int n from auth.users where id=$1`, [stuck])).rows[0].n).toBe(1);
    expect((await pgc.query(`select deletion_requested_at is not null pending from profiles where user_id=$1`, [stuck])).rows[0].pending).toBe(true);
    // The next run, with storage working, finishes the job.
    expect((await processDeletions({ db }, new Date(Date.now() + 1000))).deleted).toContain(stuck);
    expect((await pgc.query(`select count(*)::int n from storage.objects where name like $1`, [`${stuck}/%`])).rows[0].n).toBe(0);
  });

  it("will not delete a paying user until the subscription can be cancelled", async () => {
    await pgc.query(`update profiles set deletion_requested_at=now() where user_id=$1`, [paidUser]);
    const without = await processDeletions({ db }, new Date(Date.now() + 1000));
    expect(without.failed.map((f) => f.userId)).toContain(paidUser);
    const cancel = vi.fn(async () => {});
    const withCancel = await processDeletions({ db, cancelSubscription: cancel }, new Date(Date.now() + 1000));
    expect(cancel).toHaveBeenCalledWith(`sub_${tag}`);
    expect(withCancel.deleted).toContain(paidUser);
  });

  it("cancels a Razorpay subscription immediately before deleting (D122)", async () => {
    rzpUser = await createUser(pgc, "delrzp");
    await pgc.query(`insert into subscriptions (user_id, provider, status, provider_status, razorpay_subscription_id) values ($1,'razorpay','active','active',$2)`, [rzpUser, `sub_rzp${tag}`]);
    await pgc.query(`update profiles set deletion_requested_at=now() where user_id=$1`, [rzpUser]);
    const without = await processDeletions({ db }, new Date(Date.now() + 1000));
    expect(without.failed.find((f) => f.userId === rzpUser)?.error).toMatch(/RAZORPAY_KEY_ID/);
    const cancelRazorpay = vi.fn(async () => {});
    const stripe = vi.fn(async () => {});
    const res = await processDeletions({ db, cancelRazorpay, cancelSubscription: stripe }, new Date(Date.now() + 1000));
    expect(cancelRazorpay).toHaveBeenCalledWith(`sub_rzp${tag}`);
    expect(stripe).not.toHaveBeenCalled();
    expect(res.deleted).toContain(rzpUser);
  });
});
