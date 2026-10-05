import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../supabase/tests/helpers";
import { cacheSignals, recordAgentRuns, saveShortlist } from "../src/persist";
import { company } from "./synthetic";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let userId: string;
let campaignId: string;
const tag = Date.now().toString(36);

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  userId = await createUser(pgc, "persist");
  campaignId = (await pgc.query(`insert into campaigns (user_id, state) values ($1, 'shortlisting') returning id`, [userId])).rows[0].id;
});
afterAll(async () => {
  await pgc.query(`delete from auth.users where id = $1`, [userId]);
  await pgc.query(`delete from companies where domain like $1`, [`%-${tag}.test`]);
  await pgc.end();
});

describe("stage persistence", () => {
  it("saves the shortlist into the global cache and the user's campaign, idempotently", async () => {
    const c = company(1, { domain: `cache-1-${tag}.test` });
    const signal = { type: "funding_round", summary: "Series B", source_url: "https://news.test/x", observed_at: "2026-09-01T00:00:00.000Z", weight: 0.35, polarity: "positive" as const };
    const fit = { criteria: [], fit_score: 77, escalated: false, band: "approve" as const };
    const first = await saveShortlist(db, campaignId, [{ company: c, signals: [signal], fit, whyYou: "why" }]);
    const second = await saveShortlist(db, campaignId, [{ company: c, signals: [signal], fit, whyYou: "why" }]);
    expect(second[0]!.userCompanyId).toBe(first[0]!.userCompanyId);
    const n = await pgc.query(`select count(*)::int n from company_signals where company_id = $1`, [first[0]!.companyId]);
    expect(n.rows[0].n).toBe(1);
    expect(await cacheSignals(db, first[0]!.companyId, [{ ...signal, source_url: "https://news.test/y" }])).toBe(1);
    const uc = await pgc.query(`select status, fit_score from user_companies where id = $1`, [first[0]!.userCompanyId]);
    expect(uc.rows[0]).toEqual({ status: "proposed", fit_score: "77.00" });
  });

  it("records agent runs with prompt versions", async () => {
    await recordAgentRuns(db, { userId, campaignId, engineVersionId: null, traceId: "t1" }, [
      { agent: "A5", output: { x: 1 }, promptVersion: "a5-v1", model: "m", tier: "small", costUsd: 0.01, inputHash: "h", attempts: 1, fellBack: false, webSearches: 0 },
    ]);
    const r = await pgc.query(`select agent, prompt_version, trace_id from agent_runs where campaign_id = $1`, [campaignId]);
    expect(r.rows).toEqual([{ agent: "A5", prompt_version: "a5-v1", trace_id: "t1" }]);
  });
});
