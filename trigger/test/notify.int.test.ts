import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { FixtureStore, MemoryLedger } from "@app/integrations/base";
import { ResendAdapter } from "@app/integrations/resend";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../supabase/tests/helpers";
import { gateNotifier, sendDailyDigests, sendGateReminders } from "../src/notify";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let userId: string, campaignId: string, email: string;
const now = new Date("2026-10-05T12:00:00Z");
const rt = () => ({ mode: "off" as const, fixtures: new FixtureStore("/tmp/claude-501/fx-notify"), ledger: new MemoryLedger() });
const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  userId = await createUser(pgc, "notify");
  email = (await pgc.query(`select email from profiles where user_id=$1`, [userId])).rows[0].email;
  campaignId = (await pgc.query(`insert into campaigns (user_id, state) values ($1,'await_g2') returning id`, [userId])).rows[0].id;
});
afterAll(async () => {
  await pgc.query(`delete from auth.users where id=$1`, [userId]);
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
    const sent: { to: string; subject: string; key: string }[] = [];
    const fetchImpl = vi.fn(async (_u: string, init: { body: string; headers: Record<string, string> }) => {
      const b = JSON.parse(init.body);
      sent.push({ to: b.to[0], subject: b.subject, key: init.headers["Idempotency-Key"]! });
      return json({ id: `em_${sent.length}` });
    });
    return { sent, resend: new ResendAdapter(rt(), { apiKey: "re_test", from: "x <x@example.test>", appEnv: "local", allowlist: [email.toLowerCase()] }, () => {}, fetchImpl as never) };
  }

  it("emails the user when a gate opens", async () => {
    const a = adapter();
    await gateNotifier(db, a.resend, "http://localhost:3000").gateReady({ campaignId, kind: "g2", userCompanyId: null });
    expect(a.sent[0]).toMatchObject({ to: email, subject: "Project X: Your shortlist is ready to review", key: `gate-ready:${campaignId}:g2:campaign` });
  });

  it("reminds at 24 h and again at 72 h, once each", async () => {
    // The scan is global (other suites and e2e runs leave pending gates), so assert only on this user's mail.
    const a = adapter();
    const mine = () => a.sent.filter((s) => s.to === email).map((s) => s.subject);
    await pgc.query(`insert into gates (campaign_id, kind, token_id, created_at) values ($1,'g2',$2, $3)`, [campaignId, `tok-rem-${userId}`, new Date(now.getTime() - 30 * 3_600_000).toISOString()]);
    await sendGateReminders(db, a.resend, "http://x", now);
    expect(mine()).toEqual(["Project X: a step needs you"]);
    await sendGateReminders(db, a.resend, "http://x", now);
    expect(mine()).toHaveLength(1);
    await sendGateReminders(db, a.resend, "http://x", new Date(now.getTime() + 50 * 3_600_000));
    expect(mine()).toEqual(["Project X: a step needs you", "Project X: still waiting for you"]);
  });

  it("sends one daily digest when something needs the user", async () => {
    const a = adapter();
    expect(await sendDailyDigests(db, a.resend, "http://x", now)).toBeGreaterThanOrEqual(1);
    expect(a.sent.some((s) => s.key === `digest:${campaignId}:2026-10-05`)).toBe(true);
  });
});
