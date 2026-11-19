// Gmail dispatcher against local Supabase with a fake Gmail (BUILD_PLAN 4.2 to 4.6; Phase 4 exit checks 2 and 3).
import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { MailboxRevokedError, SendRejectedError } from "@app/integrations/gmail";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../supabase/tests/helpers";
import { dispatchSends, reconnectText, type SendDeps } from "../src/send";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
const users: string[] = [];
const domains: string[] = [];
const files: string[] = [];
// Monday 2026-10-05 14:00 UTC = 10:00 in New York.
const MON = new Date("2026-10-05T14:00:00Z");

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
});
afterAll(async () => {
  await db.storage.from("generated").remove(files);
  await pgc.query(`delete from auth.users where id = any($1)`, [users]);
  await pgc.query(`delete from companies where domain = any($1)`, [domains]);
  await pgc.end();
});

/** One user with a connected mailbox, an approved assignment PDF, and an approved first email plus a follow-up. */
async function world(opts: { hq?: string | null } = {}) {
  const user = await createUser(pgc, "send");
  users.push(user);
  const tag = user.slice(0, 8);
  const mailEmail = `sender-${tag}@gmail.test`;
  const mb = (await pgc.query(`insert into mailboxes (user_id, email, status, google_sub, connected_at) values ($1,$2,'connected',$3, now()) returning id`, [user, mailEmail, `sub-${tag}`])).rows[0].id as string;
  await db.rpc("mailbox_token_put", { p_mailbox_id: mb, p_token: `rt-${tag}` });
  await pgc.query(`update profiles set cv_json = '{"name":"Asha Rao"}' where user_id=$1`, [user]);
  const camp = (await pgc.query(`insert into campaigns (user_id, state) values ($1,'active') returning id`, [user])).rows[0].id;
  const domain = `send-${tag}.test`;
  domains.push(domain);
  const company = (await pgc.query(`insert into companies (domain, name, hq_country) values ($1,'Acme',$2) returning id`, [domain, opts.hq === undefined ? "US" : opts.hq])).rows[0].id;
  const uc = (await pgc.query(`insert into user_companies (campaign_id, company_id, status) values ($1,$2,'tracking') returning id`, [camp, company])).rows[0].id;
  const to = `pat-${tag}@acme.test`;
  const contact = (await pgc.query(`insert into contacts (company_id, name, title, email, email_status) values ($1,'Pat','VP Product',$2,'verified') returning id`, [company, to])).rows[0].id;
  const path = `${user}/assignments/${uc}/v1.pdf`;
  files.push(path);
  await db.storage.from("generated").upload(path, new Blob([new Uint8Array([37, 80, 68, 70])], { type: "application/pdf" }), { upsert: true });
  await pgc.query(`insert into assignments (user_company_id, version, template_id, body_json, prompt_version, status, released_to_user, file_path) values ($1,1,'t','{}','v1','approved',true,$2)`, [uc, path]);
  const initial = (await pgc.query(`insert into outreach_messages (user_company_id, contact_id, kind, subject, body, status, released_to_user) values ($1,$2,'initial','Idea for Acme',$3,'approved',true) returning id`, [uc, contact, `Hi Pat\n\nhttp://localhost:3000/b/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA\n\nAsha`])).rows[0].id as string;
  const fu1 = (await pgc.query(`insert into outreach_messages (user_company_id, contact_id, kind, subject, body, status, released_to_user, eligible_at) values ($1,$2,'follow_up_1','Idea for Acme','Following up','draft',true,'2026-10-08T00:00:00Z') returning id`, [uc, contact])).rows[0].id as string;
  return { user, mb, uc, contact, to, initial, fu1, mailEmail };
}

function fakes(behaviour: (n: number) => Promise<{ sent: true; id: string; threadId: string }> = async (n) => ({ sent: true, id: `g${n}`, threadId: "t1" })) {
  const calls: { token: string; m: Record<string, unknown> }[] = [];
  const gmail = { send: vi.fn(async (token: string, m: Record<string, unknown>) => { calls.push({ token, m }); return behaviour(calls.length); }) };
  const notes: { to: string; subject: string; idempotencyKey: string }[] = [];
  const resend = { send: vi.fn(async (n: { to: string; subject: string; idempotencyKey: string }) => { notes.push(n); return { sent: true as const, id: "r" }; }) };
  return { calls, notes, gmail, resend };
}

const deps = (f: ReturnType<typeof fakes>, user: string, now: Date): SendDeps => ({ db, gmail: f.gmail as never, resend: f.resend as never, appUrl: "http://x", now: () => now, userIds: [user] });
const status = async (id: string) => (await pgc.query(`select status, send_via, send_error, thread_ref, rfc_message_id, gmail_message_id from outreach_messages where id=$1`, [id])).rows[0];

describe("Gmail dispatcher", () => {
  it("sends the first email with the brief link and no attachment (D158), then the follow-up in the same thread after the user confirms", async () => {
    const w = await world();
    const f = fakes();
    expect((await dispatchSends(deps(f, w.user, MON))).sent).toBe(1);
    expect(f.calls).toHaveLength(1);
    const m = f.calls[0]!.m as { to: string; from: string; text: string; attachment: unknown; messageId: string; threadId: string | null };
    expect(f.calls[0]!.token).toBe(`rt-${w.user.slice(0, 8)}`);
    expect(m.to).toBe(w.to);
    expect(m.from).toBe(`"Asha Rao" <${w.mailEmail}>`);
    expect(m.attachment).toBeNull();
    expect(m.text).toContain("/b/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
    expect(m.threadId).toBeNull();
    expect(await status(w.initial)).toMatchObject({ status: "sent", send_via: "gmail", gmail_message_id: "g1", thread_ref: "t1", rfc_message_id: m.messageId });
    expect((await pgc.query(`select 1 from contact_touches where contact_id=$1 and user_id=$2`, [w.contact, w.user])).rowCount).toBe(1);

    // Follow-up: not before the user confirms "no reply yet" and the wait time has passed, which counts from the
    // first email's send (D168): 5 business days later, the following Monday.
    const thu = new Date("2026-10-08T15:00:00Z");
    const nextMon = new Date("2026-10-12T15:00:00Z");
    expect((await dispatchSends(deps(f, w.user, thu))).sent).toBe(0);
    await pgc.query(`update outreach_messages set status='approved', followup_confirmed_at=now() where id=$1`, [w.fu1]);
    expect((await dispatchSends(deps(f, w.user, thu))).sent).toBe(0);
    expect((await dispatchSends(deps(f, w.user, nextMon))).sent).toBe(1);
    const fu = f.calls[1]!.m as { threadId: string; inReplyTo: string; subject: string; attachment: unknown };
    expect(fu).toMatchObject({ threadId: "t1", inReplyTo: m.messageId, subject: "Idea for Acme", attachment: null });
    // The approved text is sent as written: nothing is appended (D154).
    expect((f.calls[1]!.m as { text: string }).text).not.toMatch(/no thanks/);
  });

  it("never sends a LinkedIn message: the user sends those by hand (D211)", async () => {
    const w = await world();
    await pgc.query(`update outreach_messages set channel = 'linkedin' where id = $1`, [w.initial]);
    const f = fakes();
    const report = await dispatchSends(deps(f, w.user, MON));
    expect(f.calls).toHaveLength(0);
    expect(report.sent).toBe(0);
    expect((await status(w.initial)).status).toBe("approved");
  });

  it("waits outside the recipient's business hours and between sends", async () => {
    const w = await world({ hq: "IN" });
    const f = fakes();
    const r = await dispatchSends(deps(f, w.user, MON)); // 19:30 in Kolkata
    expect(r.sent).toBe(0);
    expect(r.waiting.outside_hours).toBe(1);
    await pgc.query(`update companies set hq_country='US' where id=(select company_id from user_companies where id=$1)`, [w.uc]);
    // A Gmail send 10 minutes ago blocks this tick (spacing).
    await pgc.query(`insert into outreach_messages (user_company_id, contact_id, kind, body, status, released_to_user, send_via, sent_at) values ($1,$2,'follow_up_2','x','sent',true,'gmail',$3)`, [w.uc, w.contact, new Date(MON.getTime() - 10 * 60_000).toISOString()]);
    expect((await dispatchSends(deps(f, w.user, MON))).waiting.spacing).toBe(1);
    expect(f.calls).toHaveLength(0);
  });

  it("stops at the mailbox's daily cap", async () => {
    const w = await world();
    await pgc.query(`update mailboxes set daily_send_cap=1 where id=$1`, [w.mb]);
    await pgc.query(`insert into outreach_messages (user_company_id, contact_id, kind, body, status, released_to_user, send_via, sent_at) values ($1,$2,'follow_up_2','x','sent',true,'gmail',$3)`, [w.uc, w.contact, new Date(MON.getTime() - 5 * 3_600_000).toISOString()]);
    const f = fakes();
    expect((await dispatchSends(deps(f, w.user, MON))).waiting.daily_cap).toBe(1);
    expect(f.calls).toHaveLength(0);
  });

  it("forced retry: an unknown outcome is parked, never resent, and parallel ticks send once", async () => {
    const w = await world();
    const f = fakes(async () => {
      throw Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
    });
    expect((await dispatchSends(deps(f, w.user, MON))).unknown).toBe(1);
    expect(await status(w.initial)).toMatchObject({ status: "send_unknown" });
    for (let i = 0; i < 3; i++) await dispatchSends(deps(f, w.user, new Date(MON.getTime() + (i + 1) * 3_600_000)));
    expect(f.calls).toHaveLength(1);

    // Two dispatchers racing on the same approved email: the conditional claim lets exactly one through.
    const w2 = await world();
    const ok = fakes();
    const [a, b] = await Promise.all([dispatchSends(deps(ok, w2.user, MON)), dispatchSends(deps(ok, w2.user, MON))]);
    expect(a.sent + b.sent).toBe(1);
    expect(ok.calls).toHaveLength(1);
  });

  it("revoked token: pauses the mailbox, keeps the draft, emails the user once", async () => {
    const w = await world();
    const f = fakes(async () => {
      throw new MailboxRevokedError("invalid_grant");
    });
    expect((await dispatchSends(deps(f, w.user, MON))).revoked).toBe(1);
    expect((await pgc.query(`select status, last_error from mailboxes where id=$1`, [w.mb])).rows[0]).toMatchObject({ status: "revoked", last_error: "invalid_grant" });
    expect(await status(w.initial)).toMatchObject({ status: "approved" });
    expect(f.notes).toHaveLength(1);
    expect(f.notes[0]!.subject).toMatch(/reconnect Gmail/);
    expect(reconnectText("http://x", true)).toMatch(/every 7 days/);
    expect(reconnectText("http://x", false)).not.toMatch(/7 days/);
    expect((await dispatchSends(deps(f, w.user, new Date(MON.getTime() + 3_600_000)))).mailboxes).toBe(0);
    expect(f.calls).toHaveLength(1);
    expect(f.notes).toHaveLength(1);
  });

  it("a definite rejection (429) keeps the email approved for a later tick", async () => {
    const w = await world();
    const f = fakes(async () => {
      throw new SendRejectedError("gmail send HTTP 429", 429, 60_000);
    });
    expect((await dispatchSends(deps(f, w.user, MON))).rejected).toBe(1);
    expect(await status(w.initial)).toMatchObject({ status: "approved", send_via: null });
  });

  it("does nothing while the global pause is on", async () => {
    const w = await world();
    const f = fakes();
    await pgc.query(`update app_settings set value_json='true' where key='global_send_pause'`);
    try {
      expect(await dispatchSends(deps(f, w.user, MON))).toMatchObject({ paused: true, sent: 0 });
    } finally {
      await pgc.query(`update app_settings set value_json='false' where key='global_send_pause'`);
    }
    expect(f.calls).toHaveLength(0);
  });

  it("skips a suppressed contact and cancels its follow-ups", async () => {
    const w = await world();
    await pgc.query(`insert into suppression_list (email, reason) values ($1,'opt-out') on conflict do nothing`, [w.to]);
    const f = fakes();
    expect((await dispatchSends(deps(f, w.user, MON))).skipped).toBe(1);
    expect(await status(w.initial)).toMatchObject({ status: "skipped", send_error: "suppressed" });
    expect(await status(w.fu1)).toMatchObject({ status: "cancelled" });
    await pgc.query(`delete from suppression_list where email=$1`, [w.to]);
  });

  it("hands a non-allowlisted recipient back to copy-to-send", async () => {
    const w = await world();
    const f = { ...fakes(), gmail: { send: vi.fn(async () => ({ sent: false as const, reason: "not_allowlisted" as const })) } };
    expect((await dispatchSends(deps(f as never, w.user, MON))).skipped).toBe(1);
    expect(await status(w.initial)).toMatchObject({ status: "approved", send_via: "manual" });
    expect((await dispatchSends(deps(f as never, w.user, MON))).skipped).toBe(0);
  });
});
