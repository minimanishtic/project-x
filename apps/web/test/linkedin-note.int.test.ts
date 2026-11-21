import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../../supabase/tests/helpers";
import { linkedInPlanFor, setLinkedInPlan, setNoteChoice } from "../lib/linkedin-note";

// D237: the note on a LinkedIn invitation is the user's choice. They say whether their account is free or Premium,
// and tick, for each invitation, whether it goes with its note.
let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let owner: string, other: string, noteId: string, messageId: string, emailId: string, sentNoteId: string;
const tag = Date.now().toString(36);

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  owner = await createUser(pgc, "note");
  other = await createUser(pgc, "note2");
  const camp = (await pgc.query(`insert into campaigns (user_id, state) values ($1,'active') returning id`, [owner])).rows[0].id;
  const company = (await pgc.query(`insert into companies (domain, name) values ($1,'Acme') returning id`, [`note-${tag}.test`])).rows[0].id;
  const uc = (await pgc.query(`insert into user_companies (campaign_id, company_id, status) values ($1,$2,'await_g5') returning id`, [camp, company])).rows[0].id;
  const person = async (name: string) => (await pgc.query(`insert into contacts (company_id, name, title) values ($1,$2,'VP') returning id`, [company, name])).rows[0].id as string;
  const msg = async (contact: string, kind: string, channel: string, status: string) =>
    (await pgc.query(`insert into outreach_messages (user_company_id, contact_id, kind, channel, body, status, released_to_user) values ($1,$2,$3,$4,'text',$5,true) returning id`, [uc, contact, kind, channel, status])).rows[0].id as string;
  const [ann, bo, cy] = [await person("Ann"), await person("Bo"), await person("Cy")];
  noteId = await msg(ann, "initial", "linkedin", "draft");
  messageId = await msg(ann, "follow_up_1", "linkedin", "draft");
  emailId = await msg(bo, "initial", "email", "draft");
  sentNoteId = await msg(cy, "initial", "linkedin", "sent");
});
afterAll(async () => {
  await pgc.query(`delete from auth.users where id = any($1)`, [[owner, other]]);
  await pgc.query(`delete from companies where domain = $1`, [`note-${tag}.test`]);
  await pgc.end();
});

describe("the LinkedIn account the user says they have", () => {
  it("is not known until they say, then is saved and can be changed", async () => {
    expect(await linkedInPlanFor(db, owner)).toBeNull();
    expect((await setLinkedInPlan(db, owner, "free")).status).toBe(200);
    expect(await linkedInPlanFor(db, owner)).toBe("free");
    expect((await setLinkedInPlan(db, owner, "premium")).status).toBe(200);
    expect(await linkedInPlanFor(db, owner)).toBe("premium");
    expect(await linkedInPlanFor(db, other)).toBeNull();
  });

  it("refuses anything that is not free or premium", async () => {
    expect((await setLinkedInPlan(db, owner, "business")).status).toBe(400);
    expect((await setLinkedInPlan(db, owner, undefined)).status).toBe(400);
    expect(await linkedInPlanFor(db, owner)).toBe("premium");
  });
});

describe("the choice to send one invitation with or without its note", () => {
  const choice = async (id: string) => (await pgc.query(`select with_note from outreach_messages where id=$1`, [id])).rows[0].with_note;

  it("starts with no choice made, and saves the user's tick either way", async () => {
    expect(await choice(noteId)).toBeNull();
    expect((await setNoteChoice(db, owner, noteId, false)).status).toBe(200);
    expect(await choice(noteId)).toBe(false);
    expect((await setNoteChoice(db, owner, noteId, true)).status).toBe(200);
    expect(await choice(noteId)).toBe(true);
  });

  it("is the owner's only", async () => {
    expect((await setNoteChoice(db, other, noteId, false)).status).toBe(404);
    expect(await choice(noteId)).toBe(true);
  });

  it("applies to the note on a LinkedIn invitation and to nothing else", async () => {
    expect((await setNoteChoice(db, owner, messageId, false)).status).toBe(400); // the message after they accept
    expect((await setNoteChoice(db, owner, emailId, false)).status).toBe(400); // an email
    expect(await choice(messageId)).toBeNull();
    expect(await choice(emailId)).toBeNull();
  });

  it("cannot be changed once the invitation is marked sent", async () => {
    expect((await setNoteChoice(db, owner, sentNoteId, false)).status).toBe(409);
  });

  it("needs a yes or a no", async () => {
    expect((await setNoteChoice(db, owner, noteId, "yes")).status).toBe(400);
  });
});
