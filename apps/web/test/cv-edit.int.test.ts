import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../../supabase/tests/helpers";
import { SYNTHETIC_CV } from "../../../trigger/test/synthetic";
import { editParsedCv } from "../lib/cv-edit";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let userId: string;

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  userId = await createUser(pgc, "cvedit");
  await pgc.query(`update profiles set cv_json=$2 where user_id=$1`, [userId, SYNTHETIC_CV]);
});
afterAll(async () => {
  await pgc.query(`delete from auth.users where id=$1`, [userId]);
  await pgc.end();
});

describe("parsed CV corrections (3.1)", () => {
  it("keeps ids, applies text fixes and removals, and recomputes facts", async () => {
    const b1 = SYNTHETIC_CV.roles[0]!.bullets[0]!;
    const b2 = SYNTHETIC_CV.roles[0]!.bullets[1]!;
    const r = await editParsedCv(db, userId, { headline: "Senior PM", bullets: [{ id: b1.id, text: "Led checkout redesign that lifted conversion by 19% across 2.4M monthly users." }, { id: b2.id, text: b2.text, remove: true }] });
    expect(r.status).toBe(200);
    const cv = (await pgc.query(`select cv_json from profiles where user_id=$1`, [userId])).rows[0].cv_json;
    expect(cv.headline).toBe("Senior PM");
    expect(cv.roles[0].bullets[0].id).toBe(b1.id);
    expect(cv.roles[0].bullets[0].metrics).toEqual(["19%", "2.4m"]);
    expect(cv.facts.numbers).toContain("19%");
    expect(cv.roles[0].bullets.map((b: { id: string }) => b.id)).not.toContain(b2.id);
  });

  it("is refused once the search has started", async () => {
    await pgc.query(`insert into campaigns (user_id, state) values ($1,'active')`, [userId]);
    expect((await editParsedCv(db, userId, { headline: null, bullets: [] })).status).toBe(409);
  });
});
