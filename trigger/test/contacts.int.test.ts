import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../supabase/tests/helpers";
import { PEOPLE_CACHE_DAYS, isProfileSuppressed, isSuppressed, loadCompanyPeople, recordTouch, saveCompanyPeople, touchesForApolloId, touchesForContact, upsertCompany, upsertContact } from "../src/persist";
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

  describe("people found on LinkedIn (D211)", () => {
    const dana = { name: "Dana Reyes", title: "Head of Product Marketing", profile_url: `https://www.linkedin.com/in/Dana-${tag}/` };
    const omar = { name: "Omar Haddad", title: null, profile_url: `https://www.linkedin.com/in/omar-${tag}?trk=x` };
    const danaRef = `linkedin.com/in/dana-${tag}`;

    it("saves each person once per profile and loads them back with their link", async () => {
      const companyId = await upsertCompany(db, company(2, { domain: `people-${tag}.test` }));
      const now = new Date();
      await saveCompanyPeople(db, companyId, [dana, omar], now);
      await saveCompanyPeople(db, companyId, [dana, omar], now);
      const loaded = await loadCompanyPeople(db, companyId, now);
      expect(loaded.map((p) => p.name).sort()).toEqual(["Dana Reyes", "Omar Haddad"]);
      expect(loaded.find((p) => p.name === "Dana Reyes")).toMatchObject({ ref: danaRef, title: "Head of Product Marketing", linkedin_url: dana.profile_url });
      expect(loaded.find((p) => p.name === "Omar Haddad")!.title).toBeNull();
      expect((await pgc.query(`select count(*)::int as n, bool_and(email is null) as no_email from contacts where company_id = $1 and source = 'linkedin'`, [companyId])).rows[0]).toEqual({ n: 2, no_email: true });
    });

    it("treats a people list older than 30 days as not saved", async () => {
      const companyId = await upsertCompany(db, company(2, { domain: `people-${tag}.test` }));
      const later = new Date(Date.now() + (PEOPLE_CACHE_DAYS + 1) * 86_400_000);
      expect(await loadCompanyPeople(db, companyId, later)).toEqual([]);
    });

    it("counts touches and checks the do-not-contact list by profile", async () => {
      const companyId = await upsertCompany(db, company(2, { domain: `people-${tag}.test` }));
      const [person] = (await loadCompanyPeople(db, companyId, new Date())).filter((p) => p.ref === danaRef);
      expect(await touchesForContact(db, "linkedin", danaRef, new Date())).toEqual({ lastTouchedAt: null, usersThisWeek: 0 });
      await recordTouch(db, person!.id, users[0]!, companyId);
      expect((await touchesForContact(db, "linkedin", danaRef, new Date())).usersThisWeek).toBe(1);
      expect(await isProfileSuppressed(db, dana.profile_url)).toBe(false);
      await pgc.query(`insert into suppression_list (linkedin_url, reason) values ($1, 'replied no')`, [danaRef]);
      expect(await isProfileSuppressed(db, dana.profile_url)).toBe(true);
      await pgc.query(`delete from suppression_list where linkedin_url = $1`, [danaRef]);
    });
  });

  it("checks the suppression list case-insensitively", async () => {
    await pgc.query(`insert into suppression_list (email, reason) values ($1, 'opt-out')`, [`blocked-${tag}@acme.test`]);
    expect(await isSuppressed(db, `BLOCKED-${tag}@acme.test`)).toBe(true);
    expect(await isSuppressed(db, `fine-${tag}@acme.test`)).toBe(false);
  });
});
