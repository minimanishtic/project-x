import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../../supabase/tests/helpers";
import { computeMetrics, setApplicationStatus } from "../lib/metrics";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let userId: string, ucId: string, roleId: string, otherRole: string;
const tag = Date.now().toString(36);

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  userId = await createUser(pgc, "metrics");
  const camp = (await pgc.query(`insert into campaigns (user_id, state) values ($1,'active') returning id`, [userId])).rows[0].id;
  const company = (await pgc.query(`insert into companies (domain, name) values ($1,'Acme') returning id`, [`met-${tag}.test`])).rows[0].id;
  const company2 = (await pgc.query(`insert into companies (domain, name) values ($1,'Other') returning id`, [`met2-${tag}.test`])).rows[0].id;
  ucId = (await pgc.query(`insert into user_companies (campaign_id, company_id, status) values ($1,$2,'tracking') returning id`, [camp, company])).rows[0].id;
  roleId = (await pgc.query(`insert into roles (company_id, title, url, source, dedup_hash) values ($1,'PM','https://x.test/1','greenhouse',$2) returning id`, [company, `h1-${tag}`])).rows[0].id;
  otherRole = (await pgc.query(`insert into roles (company_id, title, url, source, dedup_hash) values ($1,'PM','https://x.test/2','greenhouse',$2) returning id`, [company2, `h2-${tag}`])).rows[0].id;
  await pgc.query(`insert into gates (campaign_id, kind, token_id, status, created_at, decided_at) values ($1,'g2',$2,'decided', now() - interval '2 hours', now() - interval '1 hour')`, [camp, `tok-met-${tag}`]);
});
afterAll(async () => {
  await pgc.query(`delete from auth.users where id=$1`, [userId]);
  await pgc.query(`delete from companies where domain like $1`, [`%met%-${tag}.test`]);
  await pgc.end();
});

describe("application status and metrics (3.9, 3.10)", () => {
  it("records application status per role with an event, only for the user's own company roles", async () => {
    expect((await setApplicationStatus(db, userId, { userCompanyId: ucId, roleId, status: "maybe" })).status).toBe(400);
    expect((await setApplicationStatus(db, userId, { userCompanyId: ucId, roleId: otherRole, status: "applied" })).status).toBe(404);
    expect((await setApplicationStatus(db, userId, { userCompanyId: ucId, roleId, status: "applied" })).status).toBe(200);
    expect((await setApplicationStatus(db, userId, { userCompanyId: ucId, roleId, status: "interviewing" })).status).toBe(200);
    const a = await pgc.query(`select status from applications where user_id=$1`, [userId]);
    expect(a.rows).toEqual([{ status: "interviewing" }]);
    const e = await pgc.query(`select count(*)::int n from events where user_id=$1 and name='application.status'`, [userId]);
    expect(e.rows[0].n).toBe(2);
  });

  it("computes SPEC 18 metrics including activation and interviews", async () => {
    const m = await computeMetrics(db);
    expect(m.users).toBeGreaterThanOrEqual(1);
    expect(m.interviews).toBeGreaterThanOrEqual(1);
    expect(m.medianMinutesPerGate.g2).toBeGreaterThan(0);
    expect(m.activationRate).toBeGreaterThan(0);
  });
});
