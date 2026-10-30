import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { FixtureStore, MemoryLedger } from "@app/integrations/base";
import { ResendAdapter } from "@app/integrations/resend";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../supabase/tests/helpers";
import { gateNotifier, sendDailyDigests, sendDraftsReady, sendGateReminders } from "../src/notify";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let userId: string, campaignId: string, email: string, ucId: string;
const tag = Date.now().toString(36);
const now = new Date("2026-10-05T12:00:00Z");
const rt = () => ({ mode: "off" as const, fixtures: new FixtureStore("/tmp/claude-501/fx-notify"), ledger: new MemoryLedger() });
const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  userId = await createUser(pgc, "notify");
  email = (await pgc.query(`select email from profiles where user_id=$1`, [userId])).rows[0].email;
  await pgc.query(`update profiles set concierge=true where user_id=$1`, [userId]); // D144: off by default; the hold tests need it on
  campaignId = (await pgc.query(`insert into campaigns (user_id, state) values ($1,'await_g2') returning id`, [userId])).rows[0].id;
  const company = (await pgc.query(`insert into companies (domain, name) values ($1,'Acme') returning id`, [`notify-${tag}.test`])).rows[0].id;
  ucId = (await pgc.query(`insert into user_companies (campaign_id, company_id, status) values ($1,$2,'await_g3') returning id`, [campaignId, company])).rows[0].id;
});
afterAll(async () => {
  await pgc.query(`delete from auth.users where id=$1`, [userId]);
  await pgc.query(`delete from companies where domain=$1`, [`notify-${tag}.test`]);
  await pgc.end();
});

describe("Resend allowlist rail", () => {
  it("never emails an address outside EMAIL_ALLOWLIST outside production, and logs the skip", async () => {
    const fetchImpl = vi.fn();
    const log = vi.fn();
    const r = new ResendAdapter(rt(), { apiKey: "re_test", from: "Project X <hi@example.test>", appEnv: "staging", allowlist: ["ok@example.test"] }, log, fetchImpl);
    expect(await r.send({ to: "stranger@example.test", subject: "s", text: "t", idempotencyKey: "k1" }, { userId: null, campaignId: null, step: "t" })).toEqual({ sent: false, reason: "not_allowlisted" });
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(log.mock.calls[0]![0]).toMatch(/not in EMAIL_ALLOWLIST/);
  });

  it("sends to allowlisted addresses with an idempotency key", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(json({ id: "em_1" }));
    const r = new ResendAdapter(rt(), { apiKey: "re_test", from: "Project X <hi@example.test>", appEnv: "staging", allowlist: ["ok@example.test"] }, () => {}, fetchImpl);
    expect(await r.send({ to: "OK@example.test", subject: "s", text: "t", idempotencyKey: "gate-ready:1" }, { userId: null, campaignId: null, step: "t" })).toEqual({ sent: true, id: "em_1" });
    expect(fetchImpl.mock.calls[0]![1].headers["Idempotency-Key"]).toBe("gate-ready:1");
  });
});

describe("gate notifications", () => {
  function adapter() {
    const sent: { to: string; subject: string; key: string; text: string }[] = [];
    const fetchImpl = vi.fn(async (_u: string, init: { body: string; headers: Record<string, string> }) => {
      const b = JSON.parse(init.body);
      sent.push({ to: b.to[0], subject: b.subject, text: b.text, key: init.headers["Idempotency-Key"]! });
      return json({ id: `em_${sent.length}` });
    });
    return { sent, resend: new ResendAdapter(rt(), { apiKey: "re_test", from: "x <x@example.test>", appEnv: "local", allowlist: [email.toLowerCase()] }, () => {}, fetchImpl as never) };
  }

  it("emails the user when a gate opens", async () => {
    const a = adapter();
    await gateNotifier(db, a.resend, "http://localhost:3000").gateReady({ campaignId, kind: "g2", userCompanyId: null });
    expect(a.sent[0]).toMatchObject({ to: email, subject: "Project X: Your shortlist is ready to review", key: `gate-ready:${campaignId}:g2:campaign` });
  });

  it("keeps the campaign going when the gate email is refused: records it and alerts (V8, 2026-10-30)", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ message: "You can only send testing emails to your own email address" }), { status: 403 }));
    const resend = new ResendAdapter(rt(), { apiKey: "re_test", from: "x <x@example.test>", appEnv: "local", allowlist: [email.toLowerCase()] }, () => {}, fetchImpl as never);
    const ops = { send: vi.fn(async () => ({ delivered: false })) };
    await expect(gateNotifier(db, resend, "http://x", ops).gateReady({ campaignId, kind: "g1", userCompanyId: null })).resolves.toBeUndefined();
    expect(ops.send).toHaveBeenCalledWith(expect.objectContaining({ kind: "notify_failed" }));
    const row = await pgc.query(`select after_json from audit_log where action='notify.failed' and entity_id=$1 order by created_at desc limit 1`, [campaignId]);
    expect(row.rows[0].after_json).toMatchObject({ kind: "g1", error: "resend HTTP 403" });
  });

  it("sends one reminder per user after 24 h listing every waiting step, at most one a day, no 72 h reminder (D165)", async () => {
    // The scan is global (other suites and e2e runs leave pending gates), so assert only on this user's mail.
    const a = adapter();
    const mine = () => a.sent.filter((s) => s.to === email);
    const ago = (h: number, from = now) => new Date(from.getTime() - h * 3_600_000).toISOString();
    await pgc.query(`insert into gates (campaign_id, kind, token_id, created_at, ready_at) values ($1,'g2',$2,$3,$3)`, [campaignId, `tok-rem-${userId}`, ago(30)]);
    await pgc.query(`insert into gates (campaign_id, user_company_id, kind, token_id, created_at, ready_at) values ($1,$2,'g4',$3,$4,$4)`, [campaignId, ucId, `tok-rem4-${tag}`, ago(50)]);
    await pgc.query(`insert into gates (campaign_id, user_company_id, kind, token_id, created_at, ready_at) values ($1,$2,'g5',$3,$4,$4)`, [campaignId, ucId, `tok-rem5-${tag}`, ago(23)]);
    try {
      await sendGateReminders(db, a.resend, "http://x", now);
      expect(mine().map((m) => m.subject)).toEqual(["Project X: 2 steps need you"]);
      expect(mine()[0]!.text).toContain("- Approve roles and a CV for Acme (waiting 2 days)\n- Review your shortlist (waiting 1 day)");
      expect(mine()[0]!.text).toContain("Project X never sends outreach. Only you do.");
      await sendGateReminders(db, a.resend, "http://x", now);
      expect(mine()).toHaveLength(1);
      // The g5 step passes 24 h two hours later, but the user had a reminder today: it waits for the next one.
      await sendGateReminders(db, a.resend, "http://x", new Date(now.getTime() + 2 * 3_600_000));
      expect(mine()).toHaveLength(1);
      await sendGateReminders(db, a.resend, "http://x", new Date(now.getTime() + 25 * 3_600_000));
      expect(mine().map((m) => m.subject)).toEqual(["Project X: 2 steps need you", "Project X: a step needs you"]);
      await sendGateReminders(db, a.resend, "http://x", new Date(now.getTime() + 80 * 3_600_000));
      expect(mine()).toHaveLength(2);
    } finally {
      await pgc.query(`update gates set status='decided' where token_id = any($1)`, [[`tok-rem4-${tag}`, `tok-rem5-${tag}`]]);
    }
  });

  it("sends one daily digest when something needs the user", async () => {
    const a = adapter();
    expect(await sendDailyDigests(db, a.resend, "http://x", now)).toBeGreaterThanOrEqual(1);
    expect(a.sent.some((s) => s.key === `digest:${campaignId}:2026-10-05`)).toBe(true);
  });
});

describe("concierge hold (C5)", () => {
  function adapter() {
    const sent: { to: string; subject: string; key: string; text: string }[] = [];
    const fetchImpl = vi.fn(async (_u: string, init: { body: string; headers: Record<string, string> }) => {
      const b = JSON.parse(init.body);
      sent.push({ to: b.to[0], subject: b.subject, text: b.text, key: init.headers["Idempotency-Key"]! });
      return json({ id: `em_${sent.length}` });
    });
    const resend = new ResendAdapter(rt(), { apiKey: "re_test", from: "x <x@example.test>", appEnv: "local", allowlist: [email.toLowerCase()] }, () => {}, fetchImpl as never);
    return { sent, resend, mine: () => sent.filter((m) => m.to === email) };
  }
  const readyAt = async (gateId: string) => (await pgc.query(`select ready_at from gates where id=$1`, [gateId])).rows[0].ready_at;

  it("does not email a concierge user when a company gate opens, and leaves the gate not ready", async () => {
    const a = adapter();
    const gateId = (await pgc.query(`insert into gates (campaign_id, user_company_id, kind, token_id) values ($1,$2,'g3',$3) returning id`, [campaignId, ucId, `tok-hold-${tag}`])).rows[0].id;
    await gateNotifier(db, a.resend, "http://x").gateReady({ campaignId, kind: "g3", userCompanyId: ucId });
    expect(a.mine()).toEqual([]);
    expect(await readyAt(gateId)).toBeNull();
  });

  it("sends no reminder and no digest line for a held gate, however old", async () => {
    const a = adapter();
    const later = new Date(now.getTime() + 100 * 3_600_000);
    await pgc.query(`update gates set created_at=$2 where token_id=$1`, [`tok-hold-${tag}`, new Date(now.getTime() - 80 * 3_600_000).toISOString()]);
    await pgc.query(`update gates set status='decided' where campaign_id=$1 and kind='g2'`, [campaignId]);
    await sendGateReminders(db, a.resend, "http://x", later);
    await sendDailyDigests(db, a.resend, "http://x", later);
    expect(a.mine()).toEqual([]);
  });

  it("emails once with the company name when the drafts are released, then reminders count from release", async () => {
    const a = adapter();
    const gateId = (await pgc.query(`select id from gates where token_id=$1`, [`tok-hold-${tag}`])).rows[0].id;
    expect(await sendDraftsReady(db, a.resend, "http://x", gateId)).toBe(false); // still held
    const released = new Date(now.getTime() + 100 * 3_600_000);
    await pgc.query(`update gates set ready_at=$2 where id=$1`, [gateId, released.toISOString()]);
    expect(await sendDraftsReady(db, a.resend, "http://x", gateId)).toBe(true);
    expect(a.mine()).toEqual([expect.objectContaining({ subject: "Project X: An assignment is ready to review for Acme", key: `drafts-ready:${gateId}` })]);
    expect(a.mine()[0]!.text).toContain("Project X never sends outreach. Only you do.");
    await sendGateReminders(db, a.resend, "http://x", new Date(released.getTime() + 2 * 3_600_000));
    expect(a.mine()).toHaveLength(1);
    await sendGateReminders(db, a.resend, "http://x", new Date(released.getTime() + 25 * 3_600_000));
    expect(a.mine().map((m) => m.subject)).toContain("Project X: a step needs you");
  });

  it("marks a non-concierge user's company gate ready without an email of its own (D165)", async () => {
    const a = adapter();
    await pgc.query(`update profiles set concierge=false where user_id=$1`, [userId]);
    try {
      const gateId = (await pgc.query(`insert into gates (campaign_id, user_company_id, kind, token_id) values ($1,$2,'g5',$3) returning id`, [campaignId, ucId, `tok-direct-${tag}`])).rows[0].id;
      await gateNotifier(db, a.resend, "http://x").gateReady({ campaignId, kind: "g5", userCompanyId: ucId });
      expect(a.mine()).toEqual([]);
      expect(await readyAt(gateId)).not.toBeNull();
    } finally {
      await pgc.query(`update profiles set concierge=true where user_id=$1`, [userId]);
    }
  });
});
