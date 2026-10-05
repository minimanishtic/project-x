// Phase 4 rehearsal of the "20 sends" exit check without Google keys: the real GmailAdapter (token refresh, MIME,
// messages.send) against a fake Google endpoint, the real dispatcher and local Supabase, ticking every 5 minutes
// across simulated days. The live check (20 real sends from Manish's mailbox on staging) still needs the keys.
import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { inBusinessHours, MIN_GAP_MIN, OPT_OUT_LINE } from "@app/core";
import { FixtureStore, MemoryLedger } from "@app/integrations/base";
import { GmailAdapter } from "@app/integrations/gmail";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../supabase/tests/helpers";
import { dispatchSends } from "../src/send";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let user: string;
const tag = Date.now().toString(36);
const recipients = Array.from({ length: 20 }, (_, i) => `r${i}-${tag}@acme.test`);

type Sent = { at: Date; to: string; raw: string; threadId?: string };
const sent: Sent[] = [];
let clock = new Date("2026-10-05T11:00:00Z"); // Monday 07:00 New York

// Fake Google: token endpoint and messages.send, the shapes from the docs cited in the adapter.
const fakeGoogle = async (url: string, init?: RequestInit) => {
  if (url === "https://oauth2.googleapis.com/token") {
    const body = new URLSearchParams(String(init?.body));
    if (body.get("grant_type") !== "refresh_token" || body.get("refresh_token") !== "rt-rehearsal") return new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 });
    return new Response(JSON.stringify({ access_token: "ya29.fake", expires_in: 3599, token_type: "Bearer", scope: "https://www.googleapis.com/auth/gmail.send" }));
  }
  if (url === "https://gmail.googleapis.com/gmail/v1/users/me/messages/send") {
    if ((init?.headers as Record<string, string>).authorization !== "Bearer ya29.fake") return new Response("{}", { status: 401 });
    const b = JSON.parse(String(init?.body)) as { raw: string; threadId?: string };
    const raw = Buffer.from(b.raw, "base64url").toString("utf8");
    const to = /^To: (.+)$/m.exec(raw)![1]!.trim();
    sent.push({ at: clock, to, raw, threadId: b.threadId });
    return new Response(JSON.stringify({ id: `msg${sent.length}`, threadId: b.threadId ?? `thr${sent.length}`, labelIds: ["SENT"] }));
  }
  return new Response("not found", { status: 404 });
};

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  user = await createUser(pgc, "rehearsal");
  const mb = (await pgc.query(`insert into mailboxes (user_id, email, status, google_sub, connected_at) values ($1,'manish@gmail.test','connected',$2, now()) returning id`, [user, `sub-${tag}`])).rows[0].id;
  await db.rpc("mailbox_token_put", { p_mailbox_id: mb, p_token: "rt-rehearsal" });
  const camp = (await pgc.query(`insert into campaigns (user_id, state) values ($1,'active') returning id`, [user])).rows[0].id;
  for (let i = 0; i < 20; i++) {
    const co = (await pgc.query(`insert into companies (domain, name, hq_country) values ($1,$2,'US') returning id`, [`reh${i}-${tag}.test`, `Co ${i}`])).rows[0].id;
    const uc = (await pgc.query(`insert into user_companies (campaign_id, company_id, status) values ($1,$2,'tracking') returning id`, [camp, co])).rows[0].id;
    const ct = (await pgc.query(`insert into contacts (company_id, name, title, email, email_status) values ($1,'R','VP',$2,'verified') returning id`, [co, recipients[i]])).rows[0].id;
    await pgc.query(`insert into outreach_messages (user_company_id, contact_id, kind, subject, body, status, released_to_user) values ($1,$2,'initial',$3,$4,'approved',true)`, [uc, ct, `Idea ${i}`, `Hi\n\n${OPT_OUT_LINE}`]);
  }
});
afterAll(async () => {
  await pgc.query(`delete from auth.users where id=$1`, [user]);
  await pgc.query(`delete from companies where domain like $1`, [`reh%-${tag}.test`]);
  await pgc.end();
});

describe("20-send rehearsal (Phase 4 exit check 1, simulated)", () => {
  it("sends all 20 exactly once, at most 10 per 24 h, spaced, inside New York business hours", async () => {
    const gmail = new GmailAdapter({ mode: "off", fixtures: new FixtureStore("/tmp/claude-501/fx-reh"), ledger: new MemoryLedger() }, { clientId: "cid", clientSecret: "sec", redirectUri: "http://x/cb", appEnv: "staging", allowlist: recipients }, () => {}, fakeGoogle as never);
    const resend = { send: async () => ({ sent: true as const, id: "r" }) };
    for (let tick = 0; tick < 12 * 24 * 5 && sent.length < 20; tick++) {
      await dispatchSends({ db, gmail, resend: resend as never, appUrl: "http://x", now: () => clock, userIds: [user] });
      clock = new Date(clock.getTime() + 5 * 60_000);
    }
    expect(sent).toHaveLength(20);
    expect(new Set(sent.map((s) => s.to)).size).toBe(20);
    for (const s of sent) expect(inBusinessHours(s.at, "America/New_York")).toBe(true);
    for (let i = 1; i < sent.length; i++) expect(sent[i]!.at.getTime() - sent[i - 1]!.at.getTime()).toBeGreaterThanOrEqual(MIN_GAP_MIN * 60_000);
    for (let i = 10; i < sent.length; i++) expect(sent[i]!.at.getTime() - sent[i - 10]!.at.getTime()).toBeGreaterThanOrEqual(86_400_000);
    for (const s of sent) {
      expect(s.raw).toMatch(/^Message-ID: <px\.[0-9a-f-]+@gmail\.test>$/m);
      expect(s.raw).toMatch(/^From: manish@gmail\.test$/m);
    }
    const rows = (await pgc.query(`select count(*)::int n from outreach_messages om join user_companies uc on uc.id=om.user_company_id join campaigns c on c.id=uc.campaign_id where c.user_id=$1 and om.status='sent' and om.send_via='gmail'`, [user])).rows[0].n;
    expect(rows).toBe(20);
    console.info(`[rehearsal] 20 sends from ${sent[0]!.at.toISOString()} to ${sent[19]!.at.toISOString()}`);
  });
});
