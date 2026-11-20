// Audit I2 and W8: spend was added up in code from fetched rows, and a request returns at most 1,000 rows
// (supabase/config.toml max_rows), so the caps and the admin cost page stopped counting there. The sums are now SQL.
import type pg from "pg";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../../supabase/tests/helpers";
import { campaignCostByVendor, dbSpendSource, liveSpendUsd, userSpendSince } from "../src/db";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let user: string, campaign: string, other: string;
const VENDOR = "anthropic";

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  user = await createUser(pgc, "spend");
  campaign = (await pgc.query(`insert into campaigns (user_id, state, budget_usd, run_started_at) values ($1,'active',30,'2031-05-01T00:00:00Z') returning id`, [user])).rows[0].id;
  other = (await pgc.query(`insert into campaigns (user_id, state, budget_usd) values ($1,'closed',30) returning id`, [user])).rows[0].id;
  // 1,500 live rows of 1 cent in the campaign after its start (15.00), 300 before it (3.00), 200 fixture rows (not
  // counted), 100 live Apify rows of 2 cents (2.00), and 5 rows in another campaign (not counted here).
  const rows = (n: number, vendor: string, cost: number, fixture: boolean, at: string, camp: string) =>
    pgc.query(
      `insert into usage_ledger (user_id, campaign_id, vendor, step, cost_usd, is_fixture, created_at) select $1, $2, $3, 'test', $4, $5, $6::timestamptz from generate_series(1, $7)`,
      [user, camp, vendor, cost, fixture, at, n],
    );
  await rows(1500, VENDOR, 0.01, false, "2031-05-02T00:00:00Z", campaign);
  await rows(300, VENDOR, 0.01, false, "2031-04-01T00:00:00Z", campaign);
  await rows(200, VENDOR, 0.5, true, "2031-05-02T00:00:00Z", campaign);
  await rows(100, "apify", 0.02, false, "2031-05-02T00:00:00Z", campaign);
  await rows(5, VENDOR, 1, false, "2031-05-02T00:00:00Z", other);
});
afterAll(async () => {
  await pgc.query(`delete from usage_ledger where user_id=$1`, [user]);
  await pgc.query(`delete from auth.users where id=$1`, [user]);
  await pgc.end();
});

describe("spend is summed in SQL, past 1,000 ledger rows (audit I2, W8)", () => {
  it("counts every live row of a campaign against its budget", async () => {
    expect(await dbSpendSource(db).campaignSpendUsd(campaign)).toBeCloseTo(15 + 3 + 2, 6);
  });

  it("counts every live LLM row since the campaign's latest start against the dev cap", async () => {
    expect(await dbSpendSource(db).liveLlmSpendUsd(campaign)).toBeCloseTo(15, 6);
  });

  it("sums one vendor's live spend for a campaign", async () => {
    expect(await liveSpendUsd(db, VENDOR, campaign)).toBeCloseTo(18, 6);
    expect(await liveSpendUsd(db, "apify", campaign)).toBeCloseTo(2, 6);
  });

  it("gives the admin cost page the full spend per vendor and the number of fixture calls", async () => {
    expect(await campaignCostByVendor(db, campaign)).toEqual({ total: expect.closeTo(20, 6), byVendor: { anthropic: expect.closeTo(18, 6), apify: expect.closeTo(2, 6) }, fixtureCalls: 200 });
  });

  it("sums a user's live spend since a date for the metrics page", async () => {
    const spend = await userSpendSince(db, "2031-04-15T00:00:00Z");
    expect(spend.get(user)).toBeCloseTo(15 + 2 + 5, 6);
  });
});
