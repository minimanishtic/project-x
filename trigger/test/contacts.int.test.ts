import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../supabase/tests/helpers";
import { isSuppressed, recordTouch, touchesForApolloId, upsertCompany, upsertContact } from "../src/persist";
import { company } from "./synthetic";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
const users: string[] = [];
const tag = Date.now().toString(36);

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  users.push(await createUser(pgc, "c1"), await createUser(pgc, "c2"));
});
afterAll(async () => {
  await pgc.query(`delete from auth.users where id = any($1)`, [users]);
  await pgc.query(`delete from companies where domain like $1`, [`%-${tag}.test`]);
  await pgc.query(`delete from suppression_list where email = $1`, [`blocked-${tag}@acme.test`]);
  await pgc.end();
});

describe("contacts cache and collision inputs", () => {
  it("caches contacts by Apollo id and counts touches across users", async () => {
    const companyId = await upsertCompany(db, company(1, { domain: `contacts-${tag}.test` }));
    const id1 = await upsertContact(db, companyId, { apollo_id: `ap-${tag}`, name: "Ann", title: "VP Product", email: "ann@acme.test", email_status: "verified" });
    const id2 = await upsertContact(db, companyId, { apollo_id: `ap-${tag}`, name: "Ann", title: "VP Product", email: "ann@acme.test", email_status: "verified" });
    expect(id2).toBe(id1);
    expect(await touchesForApolloId(db, `ap-${tag}`, new Date())).toEqual({ lastTouchedAt: null, usersThisWeek: 0 });
    await recordTouch(db, id1, users[0]!, companyId);
    await recordTouch(db, id1, users[1]!, companyId);
    const t = await touchesForApolloId(db, `ap-${tag}`, new Date());
    expect(t.usersThisWeek).toBe(2);
    expect(t.lastTouchedAt).not.toBeNull();
  });

  it("checks the suppression list case-insensitively", async () => {
    await pgc.query(`insert into suppression_list (email, reason) values ($1, 'opt-out')`, [`blocked-${tag}@acme.test`]);
    expect(await isSuppressed(db, `BLOCKED-${tag}@acme.test`)).toBe(true);
    expect(await isSuppressed(db, `fine-${tag}@acme.test`)).toBe(false);
  });
});
