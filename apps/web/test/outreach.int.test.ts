import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../../supabase/tests/helpers";
import { otherPeopleFor, outreachFor, ownedCompany } from "../lib/data";
import { editMessage } from "../lib/edits";
import { setSendPause } from "../lib/admin";
import { confirmFollowUp, markBounce, markReply, markSent, replyStats } from "../lib/outreach";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let owner: string, other: string, ucId: string, initial: string, fu1: string, contactId: string, contactId2: string, contactId3: string;
const tag = Date.now().toString(36);
const now = new Date("2026-10-05T12:00:00Z");

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  owner = await createUser(pgc, "o");
  other = await createUser(pgc, "x");
  const camp = (await pgc.query(`insert into campaigns (user_id, state) values ($1,'active') returning id`, [owner])).rows[0].id;
  const company = (await pgc.query(`insert into companies (domain, name) values ($1,'Acme') returning id`, [`out-${tag}.test`])).rows[0].id;
  ucId = (await pgc.query(`insert into user_companies (campaign_id, company_id, status) values ($1,$2,'drafting') returning id`, [camp, company])).rows[0].id;
  contactId = (await pgc.query(`insert into contacts (company_id, name, title, email, email_status) values ($1,'Ann','VP Product',$2,'verified') returning id`, [company, `ann-${tag}@acme.test`])).rows[0].id;
  contactId2 = (await pgc.query(`insert into contacts (company_id, name, title, email, email_status) values ($1,'Bo','Head of Product',$2,'verified') returning id`, [company, `bo-${tag}@acme.test`])).rows[0].id;
  contactId3 = (await pgc.query(`insert into contacts (company_id, name, title, email, email_status) values ($1,'Cy','GPM',$2,'verified') returning id`, [company, `cy-${tag}@acme.test`])).rows[0].id;
  initial = (await pgc.query(`insert into outreach_messages (user_company_id, contact_id, kind, body, status, released_to_user) values ($1,$2,'initial','b','approved',true) returning id`, [ucId, contactId])).rows[0].id;
  fu1 = (await pgc.query(`insert into outreach_messages (user_company_id, contact_id, kind, body, status, released_to_user, eligible_at) values ($1,$2,'follow_up_1','f','draft',true,null) returning id`, [ucId, contactId])).rows[0].id;
  await pgc.query(`insert into outreach_messages (user_company_id, contact_id, kind, body, status, released_to_user) values ($1,$2,'follow_up_2','f2','draft',true)`, [ucId, contactId]);
});
afterAll(async () => {
  await pgc.query(`delete from auth.users where id = any($1)`, [[owner, other]]);
  await pgc.query(`delete from companies where domain = $1`, [`out-${tag}.test`]);
  await pgc.query(`delete from suppression_list where email = any($1)`, [[`ann-${tag}@acme.test`, `cy-${tag}@acme.test`]]);
  await pgc.end();
});

describe("contact email reveal (SPEC 15: only at Gate 5)", () => {
  it("hides the email before Gate 5 and shows it from Gate 5", async () => {
    let uc = (await ownedCompany(db, owner, ucId))!;
    expect((await outreachFor(db, owner, uc))[0]!.contact.email).toBeNull();
    await pgc.query(`update user_companies set status='await_g5' where id=$1`, [ucId]);
    uc = (await ownedCompany(db, owner, ucId))!;
    expect((await outreachFor(db, owner, uc))[0]!.contact.email).toBe(`ann-${tag}@acme.test`);
    expect(await ownedCompany(db, other, ucId)).toBeNull();
  });
});

describe("send-time collision and suppression checks (2.4)", () => {
  it("blocks a send to a contact another user reached in the last 30 days, and to a suppressed address", async () => {
    const msg2 = (await pgc.query(`insert into outreach_messages (user_company_id, contact_id, kind, body, status, released_to_user) values ($1,$2,'initial','b','approved',true) returning id`, [ucId, contactId2])).rows[0].id;
    await pgc.query(`insert into contact_touches (contact_id, user_id, company_id, touched_at) values ($1,$2,(select company_id from contacts where id=$1), $3)`, [contactId2, other, new Date(now.getTime() - 5 * 86_400_000).toISOString()]);
    expect((await markSent(db, owner, msg2, now)).body).toMatchObject({ error: expect.stringMatching(/Someone else contacted/) });
    const msg3 = (await pgc.query(`insert into outreach_messages (user_company_id, contact_id, kind, body, status, released_to_user) values ($1,$2,'initial','b','approved',true) returning id`, [ucId, contactId3])).rows[0].id;
    await pgc.query(`insert into suppression_list (email, reason) values ($1,'opt-out')`, [`cy-${tag}@acme.test`]);
    expect((await markSent(db, owner, msg3, now)).status).toBe(409);
    const st = await pgc.query(`select status from outreach_messages where id=$1`, [msg3]);
    expect(st.rows[0].status).toBe("skipped");
  });
});

describe("copy-to-send, follow-ups and replies", () => {
  it("only the owner can mark an approved email as sent, which records a touch", async () => {
    expect((await markSent(db, other, initial, now)).status).toBe(404);
    expect((await markSent(db, owner, fu1, now)).status).toBe(409);
    expect((await markSent(db, owner, initial, now)).status).toBe(200);
    expect((await markSent(db, owner, initial, now)).status).toBe(409);
    const t = await pgc.query(`select count(*)::int n from contact_touches where contact_id=$1 and user_id=$2`, [contactId, owner]);
    expect(t.rows[0].n).toBe(1);
  });

  it("dates follow-up 1 five business days after \"I sent it\" and follow-up 2 not yet (D168)", async () => {
    const r = await pgc.query(`select kind, eligible_at from outreach_messages where contact_id=$1 and kind <> 'initial' order by kind`, [contactId]);
    expect(r.rows.map((x) => [x.kind, x.eligible_at?.toISOString() ?? null])).toEqual([["follow_up_1", "2026-10-12T12:00:00.000Z"], ["follow_up_2", null]]);
  });

  it("holds the follow-up until its wait time passes, then confirms it", async () => {
    expect((await confirmFollowUp(db, owner, fu1, now)).body).toEqual({ error: "Wait until 2026-10-12 before following up." });
    const later = new Date("2026-10-13T00:00:00Z");
    expect((await confirmFollowUp(db, owner, fu1, later)).status).toBe(200);
    const m = await pgc.query(`select status from outreach_messages where id=$1`, [fu1]);
    expect(m.rows[0].status).toBe("approved");
  });

  it("a reply cancels pending follow-ups and a 'no' adds the contact to the suppression list", async () => {
    expect((await markReply(db, owner, initial, "maybe")).status).toBe(400);
    expect((await markReply(db, owner, initial, "no", now)).status).toBe(200);
    const rows = await pgc.query(`select kind, status from outreach_messages where user_company_id=$1 and contact_id=$2 order by kind`, [ucId, contactId]);
    expect(rows.rows).toEqual([{ kind: "follow_up_1", status: "cancelled" }, { kind: "follow_up_2", status: "cancelled" }, { kind: "initial", status: "sent" }]);
    const s = await pgc.query(`select reason from suppression_list where email=$1`, [`ann-${tag}@acme.test`]);
    expect(s.rows[0].reason).toBe("replied no");
  });

  it("computes reply rate and completeness", () => {
    const s = replyStats([
      { kind: "initial", status: "sent", reply_type: "interested", contact_id: "a", followup_confirmed_at: null },
      { kind: "initial", status: "sent", reply_type: null, contact_id: "b", followup_confirmed_at: null },
      { kind: "follow_up_1", status: "approved", reply_type: null, contact_id: "b", followup_confirmed_at: "x" },
      { kind: "initial", status: "sent", reply_type: null, contact_id: "c", followup_confirmed_at: null },
      { kind: "initial", status: "approved", reply_type: null, contact_id: "d", followup_confirmed_at: null },
    ]);
    expect(s).toEqual({ sent: 3, replies: 1, replyRate: 1 / 3, completeness: 2 / 3 });
  });
});

describe("bounce marking and the global pause (4.6)", () => {
  it("a bounce suppresses the address, marks the contact unavailable and cancels follow-ups", async () => {
    const c = (await pgc.query(`insert into contacts (company_id, name, title, email, email_status) values ((select company_id from user_companies where id=$1),'Di','PM',$2,'verified') returning id`, [ucId, `di-${tag}@acme.test`])).rows[0].id;
    const sent = (await pgc.query(`insert into outreach_messages (user_company_id, contact_id, kind, body, status, released_to_user, sent_at) values ($1,$2,'initial','b','sent',true, now()) returning id`, [ucId, c])).rows[0].id;
    const fu = (await pgc.query(`insert into outreach_messages (user_company_id, contact_id, kind, body, status, released_to_user) values ($1,$2,'follow_up_1','f','approved',true) returning id`, [ucId, c])).rows[0].id;
    expect((await markBounce(db, other, sent, now)).status).toBe(404);
    expect((await markBounce(db, owner, sent, now)).status).toBe(200);
    expect((await pgc.query(`select status from outreach_messages where id=$1`, [sent])).rows[0].status).toBe("bounced");
    expect((await pgc.query(`select status from outreach_messages where id=$1`, [fu])).rows[0].status).toBe("cancelled");
    expect((await pgc.query(`select reason from suppression_list where email=$1`, [`di-${tag}@acme.test`])).rows[0].reason).toBe("bounced");
    expect((await pgc.query(`select email_status from contacts where id=$1`, [c])).rows[0].email_status).toBe("unavailable");
    await pgc.query(`delete from suppression_list where email=$1`, [`di-${tag}@acme.test`]);
  });

  it("the admin pause blocks copy-to-send and is audited", async () => {
    const c = (await pgc.query(`insert into contacts (company_id, name, title, email, email_status) values ((select company_id from user_companies where id=$1),'Ed','PM',$2,'verified') returning id`, [ucId, `ed-${tag}@acme.test`])).rows[0].id;
    const msg = (await pgc.query(`insert into outreach_messages (user_company_id, contact_id, kind, body, status, released_to_user) values ($1,$2,'initial','b','approved',true) returning id`, [ucId, c])).rows[0].id;
    await setSendPause(db, owner, true);
    try {
      expect((await markSent(db, owner, msg, now)).body).toMatchObject({ error: expect.stringMatching(/paused/) });
    } finally {
      await setSendPause(db, owner, false);
    }
    expect((await markSent(db, owner, msg, now)).status).toBe(200);
    expect((await pgc.query(`select action from audit_log where actor_id=$1 order by created_at`, [owner])).rows.map((r) => r.action)).toEqual(["sends.paused", "sends.resumed"]);
  });
});

describe("LinkedIn messages sent by hand (D211)", () => {
  const ref = (slug: string) => `linkedin.com/in/${slug}-${tag}`;
  /** A person found on LinkedIn (no email) with an approved connection note, the message and the follow-up as drafts. */
  async function person(slug: string): Promise<{ contact: string; note: string; message: string; followUp: string }> {
    const company = (await pgc.query(`select company_id from user_companies where id=$1`, [ucId])).rows[0].company_id;
    const contact = (await pgc.query(`insert into contacts (company_id, name, title, source, source_ref, linkedin_url) values ($1,$2,'Head of Product Marketing','linkedin',$3,$4) returning id`, [company, slug, ref(slug), `https://www.linkedin.com/in/${slug}-${tag}`])).rows[0].id;
    const row = async (kind: string, status: string) =>
      (await pgc.query(`insert into outreach_messages (user_company_id, contact_id, kind, channel, body, status, released_to_user) values ($1,$2,$3,'linkedin','b',$4,true) returning id`, [ucId, contact, kind, status])).rows[0].id as string;
    return { contact, note: await row("initial", "approved"), message: await row("follow_up_1", "draft"), followUp: await row("follow_up_2", "draft") };
  }
  const eligible = async (id: string) => (await pgc.query(`select eligible_at from outreach_messages where id=$1`, [id])).rows[0].eligible_at?.toISOString() ?? null;

  it("the message is ready as soon as the connection note is marked sent, and the follow-up 5 business days after the message", async () => {
    const p = await person("dana");
    expect((await markSent(db, owner, p.note, now)).status).toBe(200);
    expect(await eligible(p.message)).toBe(now.toISOString());
    expect((await pgc.query(`select count(*)::int n from contact_touches where contact_id=$1 and user_id=$2`, [p.contact, owner])).rows[0].n).toBe(1);
    // "They accepted": the message can be shown and sent straight away.
    expect((await confirmFollowUp(db, owner, p.message, now)).status).toBe(200);
    expect((await markSent(db, owner, p.message, now)).status).toBe(200);
    expect(await eligible(p.followUp)).toBe("2026-10-12T12:00:00.000Z");
  });

  it("blocks a person on the do-not-contact list (by profile) and a person another user reached in the last 30 days", async () => {
    const blocked = await person("omar");
    await pgc.query(`insert into suppression_list (linkedin_url, reason) values ($1,'replied no')`, [ref("omar")]);
    expect((await markSent(db, owner, blocked.note, now)).status).toBe(409);
    expect((await pgc.query(`select status from outreach_messages where id=$1`, [blocked.note])).rows[0].status).toBe("skipped");
    await pgc.query(`delete from suppression_list where linkedin_url = $1`, [ref("omar")]);

    const taken = await person("lee");
    await pgc.query(`insert into contact_touches (contact_id, user_id, company_id, touched_at) values ($1,$2,(select company_id from contacts where id=$1), $3)`, [taken.contact, other, new Date(now.getTime() - 5 * 86_400_000).toISOString()]);
    expect((await markSent(db, owner, taken.note, now)).body).toMatchObject({ error: expect.stringMatching(/Someone else contacted/) });
  });

  it("shows the profile link, like an email address, only from Gate 5", async () => {
    await person("kim");
    await pgc.query(`update user_companies set status='drafting' where id=$1`, [ucId]);
    let uc = (await ownedCompany(db, owner, ucId))!;
    const before = (await outreachFor(db, owner, uc)).find((m) => m.contact.name === "kim")!;
    expect(before).toMatchObject({ channel: "linkedin", contact: { email: null, linkedin_url: null } });
    await pgc.query(`update user_companies set status='await_g5' where id=$1`, [ucId]);
    uc = (await ownedCompany(db, owner, ucId))!;
    expect((await outreachFor(db, owner, uc)).find((m) => m.contact.name === "kim")!.contact.linkedin_url).toBe(`https://www.linkedin.com/in/kim-${tag}`);
  });

  it("lists the other people found at the company with their links, only from Gate 5 and only for the owner's company", async () => {
    const company = (await pgc.query(`select company_id from user_companies where id=$1`, [ucId])).rows[0].company_id;
    const extra = (await pgc.query(`insert into contacts (company_id, name, title, source, source_ref, linkedin_url) values ($1,'Pia Noor','VP Marketing','linkedin',$2,$3) returning id`, [company, ref("pia"), `https://www.linkedin.com/in/pia-${tag}`])).rows[0].id;
    await pgc.query(`insert into gates (campaign_id, user_company_id, kind, token_id, data_json) values ((select campaign_id from user_companies where id=$1), $1, 'g5', $2, $3)`, [ucId, `tok-g5-${tag}`, { otherContactIds: [extra, contactId] }]);
    await pgc.query(`update user_companies set status='drafting' where id=$1`, [ucId]);
    expect(await otherPeopleFor(db, (await ownedCompany(db, owner, ucId))!)).toEqual([]);
    await pgc.query(`update user_companies set status='await_g5' where id=$1`, [ucId]);
    // Only LinkedIn people are listed; an email contact's id in the list is ignored.
    expect(await otherPeopleFor(db, (await ownedCompany(db, owner, ucId))!)).toEqual([{ name: "Pia Noor", title: "VP Marketing", linkedin_url: `https://www.linkedin.com/in/pia-${tag}` }]);
  });

  // Q71 (D238): the message for when they accept is the only one that carries the brief (the note says nothing about
  // it, D237), so a reply that comes before it went out must not throw it away.
  const statusOf = async (id: string) => (await pgc.query(`select status from outreach_messages where id=$1`, [id])).rows[0].status as string;

  it("a reply recorded before the message with the brief went out keeps that message and cancels only the later follow-up (Q71)", async () => {
    const p = await person("tess");
    expect((await markSent(db, owner, p.note, now)).status).toBe(200);
    expect((await markReply(db, owner, p.note, "interested", now)).status).toBe(200);
    expect([await statusOf(p.message), await statusOf(p.followUp)]).toEqual(["draft", "cancelled"]);
    // It can still be shown and sent after the reply, and sending it does not bring the follow-up back.
    expect((await confirmFollowUp(db, owner, p.message, now)).status).toBe(200);
    expect((await markSent(db, owner, p.message, now)).status).toBe(200);
    expect([await statusOf(p.message), await statusOf(p.followUp), await eligible(p.followUp)]).toEqual(["sent", "cancelled", null]);
  });

  it("a reply after the message with the brief was sent cancels the follow-up, as before (Q71)", async () => {
    const p = await person("uma");
    expect((await markSent(db, owner, p.note, now)).status).toBe(200);
    expect((await confirmFollowUp(db, owner, p.message, now)).status).toBe(200);
    expect((await markSent(db, owner, p.message, now)).status).toBe(200);
    expect((await markReply(db, owner, p.note, "not_now", now)).status).toBe(200);
    expect([await statusOf(p.message), await statusOf(p.followUp)]).toEqual(["sent", "cancelled"]);
    // The follow-up is for when there is no reply, so it cannot be brought back after one.
    expect((await confirmFollowUp(db, owner, p.followUp, now)).status).toBe(409);
  });

  it("a reply of no before the message with the brief went out cancels that message too (Q71)", async () => {
    const p = await person("vik");
    expect((await markSent(db, owner, p.note, now)).status).toBe(200);
    expect((await markReply(db, owner, p.note, "no", now)).status).toBe(200);
    expect([await statusOf(p.message), await statusOf(p.followUp)]).toEqual(["cancelled", "cancelled"]);
    expect((await confirmFollowUp(db, owner, p.message, now)).status).toBe(409);
    await pgc.query(`delete from suppression_list where linkedin_url = $1`, [ref("vik")]);
  });

  it("speaks of invitations, not emails, in its refusals for LinkedIn messages (Q71)", async () => {
    const p = await person("wes");
    expect(await markReply(db, owner, p.note, "interested", now)).toEqual({ status: 409, body: { error: "Only an invitation you have sent can get a reply." } });
    expect(await confirmFollowUp(db, owner, p.message, now)).toEqual({ status: 409, body: { error: "Send the invitation first." } });
  });

  it("a reply of no puts the person's profile on the do-not-contact list, and a LinkedIn message cannot bounce", async () => {
    const p = await person("nia");
    expect((await markSent(db, owner, p.note, now)).status).toBe(200);
    expect((await markBounce(db, owner, p.note, now)).status).toBe(409);
    expect((await markReply(db, owner, p.note, "no", now)).status).toBe(200);
    expect((await pgc.query(`select count(*)::int n from suppression_list where linkedin_url = $1`, [ref("nia")])).rows[0].n).toBe(1);
    expect((await pgc.query(`select count(*)::int n from suppression_list where email like 'unknown-%' and email like $1`, [`%${p.contact}%`])).rows[0].n).toBe(0);
    await pgc.query(`delete from suppression_list where linkedin_url = $1`, [ref("nia")]);
  });

  it("edits a LinkedIn message without a subject, and keeps the connection note within LinkedIn's limit", async () => {
    const p = await person("ravi");
    expect(await editMessage(db, owner, p.note, { subject: "", body: "Hi Ravi, a shorter note." })).toEqual({ status: 200, body: { ok: true } });
    expect((await pgc.query(`select subject, body from outreach_messages where id=$1`, [p.note])).rows[0]).toEqual({ subject: null, body: "Hi Ravi, a shorter note." });
    expect(await editMessage(db, owner, p.note, { subject: "", body: "x".repeat(301) })).toEqual({ status: 400, body: { error: "A connection note can be at most 300 characters (200 on a free LinkedIn account)." } });
    expect((await editMessage(db, owner, p.message, { subject: "", body: "y".repeat(301) })).status).toBe(200);
  });

  // Found in Manish's test on staging (2026-11-23): the two people on the page swapped places after "I sent it",
  // because the list had no order within a kind and the database returns an updated row in a different place.
  it("lists people in the order their messages were written, whatever was updated last", async () => {
    const first = await person("ada");
    const second = await person("ben");
    // Written earlier, stored later: only an explicit order puts "ada" first.
    await pgc.query(`update outreach_messages set created_at = created_at - interval '1 hour' where id = any($1)`, [[second.note, second.message, second.followUp]]);
    await pgc.query(`update outreach_messages set created_at = created_at - interval '2 hours' where id = any($1)`, [[first.note, first.message, first.followUp]]);
    await pgc.query(`update user_companies set status='await_g5' where id=$1`, [ucId]);
    const order = async () => (await outreachFor(db, owner, (await ownedCompany(db, owner, ucId))!)).filter((m) => m.kind === "initial" && [first.note, second.note].includes(m.id)).map((m) => m.contact.name);
    expect(await order()).toEqual(["ada", "ben"]);
    expect((await markSent(db, owner, first.note, now)).status).toBe(200);
    expect(await order()).toEqual(["ada", "ben"]);
    expect((await markSent(db, owner, second.note, now)).status).toBe(200);
    await pgc.query(`update outreach_messages set body = 'edited' where id=$1`, [first.note]);
    expect(await order()).toEqual(["ada", "ben"]);
  });

  it("returns the reviewer's verdict with the first message, and ignores a malformed one (D214)", async () => {
    const p = await person("ines");
    const review = { mixed_quality: true, unresolved: ["[facts] a count is not in the evidence"], notes: ["[style] thin introduction"] };
    await pgc.query(`update outreach_messages set review_json = $1 where id = $2`, [review, p.note]);
    await pgc.query(`update outreach_messages set review_json = $1 where id = $2`, [{ unexpected: "shape" }, p.message]);
    const uc = (await ownedCompany(db, owner, ucId))!;
    const rows = await outreachFor(db, owner, uc);
    expect(rows.find((m) => m.id === p.note)!.review).toEqual(review);
    expect(rows.find((m) => m.id === p.message)!.review).toBeNull();
    expect(rows.find((m) => m.id === p.followUp)!.review).toBeNull();
  });
});

