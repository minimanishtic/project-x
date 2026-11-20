// Audit P4: the per-cycle counters were read, changed in code and written back as one JSON value while three company
// pipelines run at once, so updates were lost; and the contacts counter went up on every rerun of the contacts step,
// so reruns used up the cycle's allowance of 30.
import type pg from "pg";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../supabase/tests/helpers";
import { bumpCounter, contactsUsedElsewhere, tailoredCvsUsed } from "../src/counters";
import { applyGate4, contactsWithUsersMessages } from "../src/persist";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let user: string, campaign: string, companyA: string, companyB: string, ucA: string, ucB: string;

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  user = await createUser(pgc, "counters");
  campaign = (await pgc.query(`insert into campaigns (user_id, state, budget_usd) values ($1,'active',30) returning id`, [user])).rows[0].id;
  const tag = campaign.slice(0, 8);
  const company = async (n: string) => (await pgc.query(`insert into companies (name, domain) values ($1,$2) returning id`, [`Counters ${n}`, `counters-${n}-${tag}.test`])).rows[0].id as string;
  companyA = await company("a");
  companyB = await company("b");
  const uc = async (c: string) => (await pgc.query(`insert into user_companies (campaign_id, company_id, status) values ($1,$2,'drafting') returning id`, [campaign, c])).rows[0].id as string;
  ucA = await uc(companyA);
  ucB = await uc(companyB);
});
afterAll(async () => {
  await pgc.query(`delete from tailored_cvs where user_id=$1`, [user]);
  await pgc.query(`delete from auth.users where id=$1`, [user]);
  await pgc.query(`delete from companies where id = any($1)`, [[companyA, companyB]]);
  await pgc.end();
});

describe("per-cycle counters (audit P4)", () => {
  it("loses no update when many pipelines bump the same counter at once", async () => {
    const results = await Promise.all(Array.from({ length: 25 }, () => bumpCounter(db, campaign, "role_check_paid_searches")));
    expect((await pgc.query(`select counters_json->>'role_check_paid_searches' n from campaigns where id=$1`, [campaign])).rows[0].n).toBe("25");
    expect([...results].sort((a, b) => a - b)).toEqual(Array.from({ length: 25 }, (_, i) => i + 1));
    expect(await bumpCounter(db, campaign, "replacements_offered", 3)).toBe(3);
    expect((await pgc.query(`select counters_json from campaigns where id=$1`, [campaign])).rows[0].counters_json).toMatchObject({ role_check_paid_searches: 25, replacements_offered: 3 });
  });

  it("counts the cycle's contacts from the people who have messages, not from how often the step ran", async () => {
    const contact = async (c: string, n: string) => (await pgc.query(`insert into contacts (company_id, name, title, source, source_ref) values ($1,$2,'VP','linkedin',$3) returning id`, [c, n, `linkedin.com/in/${n}-${campaign.slice(0, 8)}`])).rows[0].id as string;
    const message = (ucId: string, contactId: string, kind: string) =>
      pgc.query(`insert into outreach_messages (user_company_id, contact_id, kind, channel, body, status) values ($1,$2,$3,'linkedin','x','draft')`, [ucId, contactId, kind]);
    const [a1, a2, b1] = [await contact(companyA, "ann"), await contact(companyA, "abe"), await contact(companyB, "bea")];
    for (const kind of ["initial", "follow_up_1", "follow_up_2"]) {
      await message(ucA, a1, kind);
      await message(ucA, a2, kind);
      await message(ucB, b1, kind);
    }
    // For company A's contacts step, only company B's one person is already taken; A's own two are picked again on a rerun.
    expect(await contactsUsedElsewhere(db, campaign, ucA)).toBe(1);
    expect(await contactsUsedElsewhere(db, campaign, ucB)).toBe(2);
  });

  // Audit P7: a rerun wrote over messages the user had approved, edited or sent.
  it("knows which people's messages are the user's now: approved, sent, skipped or edited ones, never plain drafts", async () => {
    const rows = (await pgc.query(`select m.id, m.kind, c.name from outreach_messages m join contacts c on c.id = m.contact_id where m.user_company_id=$1`, [ucA])).rows as { id: string; kind: string; name: string }[];
    const idOf = (name: string) => (rows.find((r) => r.name === name)! as unknown as { id: string }) && rows.find((r) => r.name === name && r.kind === "initial")!.id;
    const contactOf = async (name: string) => (await pgc.query(`select id from contacts where name=$1 and company_id=$2`, [name, companyA])).rows[0].id as string;
    expect(await contactsWithUsersMessages(db, ucA)).toEqual(new Set());
    await pgc.query(`update outreach_messages set status='approved' where id=$1`, [idOf("ann")]);
    expect(await contactsWithUsersMessages(db, ucA)).toEqual(new Set([await contactOf("ann")]));
    // An edit leaves the status on draft; the edit record marks it as the user's.
    await pgc.query(`insert into draft_edits (user_id, entity, entity_id, before_text, after_text, diff_json) values ($1,'outreach_message',$2,'x','y','[]')`, [user, idOf("abe")]);
    expect(await contactsWithUsersMessages(db, ucA)).toEqual(new Set([await contactOf("ann"), await contactOf("abe")]));
    expect(await contactsWithUsersMessages(db, ucB)).toEqual(new Set());
  });

  it("counts the cycle's tailored CVs from the saved CVs, leaving out the role being tailored again", async () => {
    const role = async (c: string, n: string) => (await pgc.query(`insert into roles (company_id, title, url, source, dedup_hash) values ($1,$2,$3,'careers_page',$4) returning id`, [c, `Role ${n}`, `https://jobs.test/${n}-${campaign.slice(0, 8)}`, `${n}-${campaign}`])).rows[0].id as string;
    const [r1, r2] = [await role(companyA, "one"), await role(companyB, "two")];
    for (const r of [r1, r2]) await pgc.query(`insert into tailored_cvs (user_id, role_id, cv_json, fact_map_json) values ($1,$2,'{}','{}')`, [user, r]);
    expect(await tailoredCvsUsed(db, user, campaign, r1)).toBe(1);
    expect(await tailoredCvsUsed(db, user, campaign, "00000000-0000-0000-0000-000000000000")).toBe(2);

    // Audit P1: Gate 4's answer was never read. The roles the user chose get their CV marked approved; a role that
    // was not offered at this gate is ignored; and nothing is approved when the user did not approve the CV.
    const status = async () => (await pgc.query(`select role_id, status from tailored_cvs where user_id=$1`, [user])).rows.reduce((m, r) => ({ ...m, [r.role_id]: r.status }), {} as Record<string, string>);
    await pgc.query(`update tailored_cvs set status='ready' where user_id=$1`, [user]);
    expect(await applyGate4(db, user, [r1], { roleIds: [r1, r2], cvApproved: true })).toEqual({ approved: 1 });
    expect(await status()).toEqual({ [r1]: "approved", [r2]: "ready" });
    await pgc.query(`update tailored_cvs set status='ready' where user_id=$1`, [user]);
    expect(await applyGate4(db, user, [r1, r2], { roleIds: [r1, r2], cvApproved: false })).toEqual({ approved: 0 });
    expect(await status()).toEqual({ [r1]: "ready", [r2]: "ready" });
  });
});
