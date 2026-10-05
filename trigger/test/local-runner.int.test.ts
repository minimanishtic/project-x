// The local in-process runner drives the real workflow against the local stack (APP_ENV=local, no Trigger key).
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resetEnvCache } from "@app/core/env";
import { connect, createUser, localKeys } from "../../supabase/tests/helpers";
import { syntheticPdf } from "../../packages/docs/test/fixtures";

let pgc: pg.Client;
let userId: string;

beforeAll(async () => {
  const k = localKeys();
  Object.assign(process.env, {
    APP_ENV: "local", LLM_MODE: "demo", FIXTURE_MODE: "replay", NEXT_PUBLIC_SUPABASE_URL: k.apiUrl, SUPABASE_SECRET_KEY: k.secretKey,
  });
  delete process.env.TRIGGER_SECRET_KEY;
  resetEnvCache();
  pgc = await connect();
  userId = await createUser(pgc, "local-runner");
});
afterAll(async () => {
  const { createClient } = await import("@supabase/supabase-js");
  const k = localKeys();
  await createClient(k.apiUrl, k.secretKey, { auth: { persistSession: false } }).storage.from("cvs").remove([`${userId}/cv.pdf`]);
  await pgc.query(`delete from auth.users where id=$1`, [userId]);
  await pgc.end();
});

describe("local runner", () => {
  it("parses an uploaded CV, then runs a campaign to Gate 2 with gates resumed through the runner", async () => {
    const { localRunner } = await import("../src/local-runner");
    const { createClient } = await import("@supabase/supabase-js");
    const k = localKeys();
    const db = createClient(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
    const path = `${userId}/cv.pdf`;
    const up = await db.storage.from("cvs").upload(path, await syntheticPdf(), { contentType: "application/pdf" });
    expect(up.error).toBeNull();

    localRunner.parseCv(userId, path);
    await localRunner.idle();
    const p = await pgc.query(`select cv_status, cv_json->'roles' as roles from profiles where user_id=$1`, [userId]);
    expect(p.rows[0].cv_status).toBe("parsed");
    expect(p.rows[0].roles.map((r: { employer: string }) => r.employer)).toEqual(["Example Payments Pvt Ltd", "Example Retail Tech"]);

    await pgc.query(`update profiles set function='product', preferences_json=$2 where user_id=$1`, [
      userId,
      { target_markets: ["IN"], locations: { preferred: ["Remote"], relocation_ok: [], excluded_onsite: [] }, remote: "any", seniority_levels: ["senior_ic"], min_years_required: 5, company_stages: ["series_a", "series_b", "series_c"], industries_in: [], industries_out: [], role_families_out: [], target_lanes: ["product"], salary_floor: null, notes: "" },
    ]);
    await pgc.query(`insert into subscriptions (user_id, status) values ($1,'active')`, [userId]);
    const campaignId = (await pgc.query(`insert into campaigns (user_id, state) values ($1,'draft') returning id`, [userId])).rows[0].id;
    localRunner.startCampaign(campaignId);
    let g1;
    for (let i = 0; i < 200 && !g1; i++) {
      g1 = (await pgc.query(`select token_id from gates where campaign_id=$1 and kind='g1' and status='waiting'`, [campaignId])).rows[0];
      if (!g1) await new Promise((r) => setTimeout(r, 25));
    }
    await localRunner.completeToken(g1.token_id, { kind: "g1", approved: true });
    let g2;
    for (let i = 0; i < 400 && !g2; i++) {
      g2 = (await pgc.query(`select id from gates where campaign_id=$1 and kind='g2' and status='waiting'`, [campaignId])).rows[0];
      if (!g2) await new Promise((r) => setTimeout(r, 25));
    }
    expect(g2).toBeTruthy();
    expect(localRunner.errors()).toEqual([]);
    await expect(localRunner.completeToken("local_waitpoint_unknown", {})).rejects.toThrow(/not known to this worker/);
  }, 60_000);
});
