// Schema for contacts and outreach without Apollo (D211): a contact can be a LinkedIn profile with no email, an
// outreach message belongs to a channel, and the do-not-contact list can hold a profile link.
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connect, createUser } from "./helpers";

let db: pg.Client;
let user: string;
let company: string;
let userCompany: string;
const tag = Date.now().toString(36);
const profile = `https://www.linkedin.com/in/dana-${tag}`;

async function one(sql: string, params: unknown[] = []): Promise<string> {
  return (await db.query(sql, params)).rows[0].id as string;
}

beforeAll(async () => {
  db = await connect();
  user = await createUser(db, "li");
  const engine = await one(`insert into engine_versions (function, semver, config_json) values ('product', $1, '{}') returning id`, [`0.0.0-li-${tag}`]);
  company = await one(`insert into companies (domain, name) values ($1, 'Acme') returning id`, [`li-${tag}.test`]);
  const campaign = await one(`insert into campaigns (user_id, engine_version_id, state) values ($1, $2, 'active') returning id`, [user, engine]);
  userCompany = await one(`insert into user_companies (campaign_id, company_id, status) values ($1, $2, 'drafting') returning id`, [campaign, company]);
});
afterAll(async () => {
  await db.query(`delete from auth.users where id = $1`, [user]);
  await db.query(`delete from companies where id = $1`, [company]);
  await db.query(`delete from engine_versions where semver = $1`, [`0.0.0-li-${tag}`]);
  await db.query(`delete from suppression_list where linkedin_url = $1 or email = $2`, [profile, `no-${tag}@acme.test`]);
  await db.end();
});

describe("LinkedIn contacts schema (D211)", () => {
  it("stores a contact found on LinkedIn with its profile link and no email", async () => {
    const id = await one(
      `insert into contacts (company_id, name, title, source, source_ref, linkedin_url) values ($1, 'Dana Reyes', 'Head of Product Marketing', 'linkedin', $2, $2) returning id`,
      [company, profile],
    );
    const row = (await db.query(`select email, linkedin_url from contacts where id = $1`, [id])).rows[0];
    expect(row).toEqual({ email: null, linkedin_url: profile });
  });

  it("puts a message on the email channel unless told otherwise, and accepts only email or linkedin", async () => {
    const contact = await one(`select id from contacts where source = 'linkedin' and source_ref = $1`, [profile]);
    const insert = (kind: string, channel?: string) =>
      db.query(
        `insert into outreach_messages (user_company_id, contact_id, kind, body${channel ? ", channel" : ""}) values ($1, $2, $3, 'hello'${channel ? ", $4" : ""}) returning channel`,
        channel ? [userCompany, contact, kind, channel] : [userCompany, contact, kind],
      );
    expect((await insert("initial")).rows[0].channel).toBe("email");
    expect((await insert("follow_up_1", "linkedin")).rows[0].channel).toBe("linkedin");
    await expect(insert("follow_up_2", "sms")).rejects.toThrow(/channel/);
  });

  it("lets the do-not-contact list hold a profile link or an email, and refuses a row with neither", async () => {
    await db.query(`insert into suppression_list (linkedin_url, reason) values ($1, 'replied no')`, [profile]);
    await db.query(`insert into suppression_list (email, reason) values ($1, 'replied no')`, [`no-${tag}@acme.test`]);
    await expect(db.query(`insert into suppression_list (linkedin_url, reason) values ($1, 'again')`, [profile])).rejects.toThrow(/duplicate/);
    await expect(db.query(`insert into suppression_list (reason) values ('nothing to match on')`)).rejects.toThrow(/suppression_list_has_key/);
  });

  it("keeps the reviewer's verdict on a message as JSON, empty unless set (D214)", async () => {
    const contact = await one(`select id from contacts where source = 'linkedin' and source_ref = $1`, [profile]);
    const review = { mixed_quality: true, unresolved: ["[facts] a count is not in the evidence"], notes: [] };
    await db.query(`update outreach_messages set review_json = $1 where user_company_id = $2 and contact_id = $3 and kind = 'initial'`, [review, userCompany, contact]);
    const rows = (await db.query(`select kind, review_json from outreach_messages where user_company_id = $1 and contact_id = $2 order by kind`, [userCompany, contact])).rows;
    expect(rows).toEqual([{ kind: "follow_up_1", review_json: null }, { kind: "initial", review_json: review }]);
  });
});

