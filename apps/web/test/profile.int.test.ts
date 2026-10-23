import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connect, createUser } from "../../../supabase/tests/helpers";

let pgc: pg.Client;
let userId: string;

beforeAll(async () => {
  pgc = await connect();
  userId = await createUser(pgc, "profilefn");
});
afterAll(async () => {
  await pgc.query(`delete from auth.users where id=$1`, [userId]);
  await pgc.end();
});

describe("profiles.function (C3 migration)", () => {
  it("accepts pmm and still refuses unknown functions", async () => {
    await pgc.query(`update profiles set function='pmm' where user_id=$1`, [userId]);
    expect((await pgc.query(`select function from profiles where user_id=$1`, [userId])).rows[0].function).toBe("pmm");
    await expect(pgc.query(`update profiles set function='astrology' where user_id=$1`, [userId])).rejects.toThrow(/profiles_function_check/);
  });
});
