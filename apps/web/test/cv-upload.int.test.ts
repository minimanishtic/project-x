// Audit W3: every CV upload started a new paid parse, limited only by having a subscription; a parse during a cycle
// replaced the CV the fact lock depends on; and a parse that could not be started left the status on "parsing" with
// the upload control hidden.
import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CV_PARSES_PER_DAY } from "@app/core";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../../supabase/tests/helpers";
import { cvUploadRefusal, startCvParse } from "../lib/cv-upload";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let userId: string;
const NOW = new Date("2031-06-10T12:00:00Z");
const profile = async () => (await pgc.query(`select cv_status, cv_error from profiles where user_id=$1`, [userId])).rows[0];

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  userId = await createUser(pgc, "cvupload");
  await pgc.query(`insert into subscriptions (user_id, provider, status, provider_status, current_period_end) values ($1,'razorpay','active','active', '2031-12-31T00:00:00Z')`, [userId]);
});
beforeEach(async () => {
  await pgc.query(`delete from events where user_id=$1`, [userId]);
  await pgc.query(`delete from campaigns where user_id=$1`, [userId]);
  await pgc.query(`update profiles set cv_path=$2, cv_status='uploaded', cv_error=null where user_id=$1`, [userId, `${userId}/cv-1.pdf`]);
});
afterAll(async () => {
  await pgc.query(`delete from auth.users where id=$1`, [userId]);
  await pgc.end();
});

describe("CV upload and parse are capped and guarded (audit W3)", () => {
  it("starts the parse, marks the CV as being read and records the start", async () => {
    const start = vi.fn(async () => {});
    expect(await startCvParse(db, userId, start, NOW)).toEqual({ status: 202, body: { status: "parsing" } });
    expect(start).toHaveBeenCalledWith(userId, `${userId}/cv-1.pdf`);
    expect((await profile()).cv_status).toBe("parsing");
    expect((await pgc.query(`select count(*)::int n from events where user_id=$1 and name='cv.parse_started'`, [userId])).rows[0].n).toBe(1);
  });

  it(`allows ${CV_PARSES_PER_DAY} parses in 24 hours, then refuses until the oldest is a day old`, async () => {
    const start = vi.fn(async () => {});
    for (let i = 0; i < CV_PARSES_PER_DAY; i++) {
      await pgc.query(`update profiles set cv_status='uploaded' where user_id=$1`, [userId]);
      expect((await startCvParse(db, userId, start, new Date(NOW.getTime() + i * 60_000))).status).toBe(202);
    }
    await pgc.query(`update profiles set cv_status='uploaded' where user_id=$1`, [userId]);
    const refused = await startCvParse(db, userId, start, new Date(NOW.getTime() + 3_600_000));
    expect(refused).toEqual({ status: 429, body: { error: `You have reached the limit of ${CV_PARSES_PER_DAY} CV uploads in 24 hours. Try again tomorrow.` } });
    expect(start).toHaveBeenCalledTimes(CV_PARSES_PER_DAY);
    expect((await profile()).cv_status).toBe("uploaded"); // nothing changed
    // The upload itself is refused too, so a sixth file never replaces the stored one.
    expect(await cvUploadRefusal(db, userId, new Date(NOW.getTime() + 3_600_000))).toMatchObject({ status: 429 });
    // A day after the first parse, one slot is free again.
    expect((await startCvParse(db, userId, start, new Date(NOW.getTime() + 24 * 3_600_000 + 1000))).status).toBe(202);
  });

  it("refuses a new CV once the search has started: the fact lock depends on the CV in use", async () => {
    await pgc.query(`insert into campaigns (user_id, state) values ($1,'active')`, [userId]);
    const start = vi.fn(async () => {});
    const refusal = { status: 409, body: { error: "Your search has started. A new CV applies from your next cycle." } };
    expect(await startCvParse(db, userId, start, NOW)).toEqual(refusal);
    expect(await cvUploadRefusal(db, userId, NOW)).toEqual(refusal);
    expect(start).not.toHaveBeenCalled();
    await pgc.query(`update campaigns set state='onboarding' where user_id=$1`, [userId]);
    expect(await cvUploadRefusal(db, userId, NOW)).toBeNull();
  });

  it("needs a subscription and an uploaded file", async () => {
    await pgc.query(`update profiles set cv_status='parsed' where user_id=$1`, [userId]);
    expect(await startCvParse(db, userId, vi.fn(), NOW)).toEqual({ status: 409, body: { error: "Upload your CV first." } });
    const other = await createUser(pgc, "cvnosub");
    expect(await startCvParse(db, other, vi.fn(), NOW)).toEqual({ status: 402, body: { error: "Start your subscription first." } });
    await pgc.query(`delete from auth.users where id=$1`, [other]);
  });

  it("when the parse cannot be started, says so and lets the user upload again instead of staying on 'parsing'", async () => {
    const start = vi.fn(async () => { throw new Error("worker unreachable"); });
    const logged: unknown[] = [];
    expect(await startCvParse(db, userId, start, NOW, (e) => logged.push(e))).toEqual({ status: 503, body: { error: "We could not start reading your CV. Upload it again in a minute." } });
    expect(await profile()).toEqual({ cv_status: "failed", cv_error: "We could not start reading your CV. Upload it again in a minute." });
    expect(logged).toHaveLength(1);
    // A start that failed does not count against the daily limit.
    expect((await pgc.query(`select count(*)::int n from events where user_id=$1 and name='cv.parse_started'`, [userId])).rows[0].n).toBe(0);
  });
});
