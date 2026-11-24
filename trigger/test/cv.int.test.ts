// The CV reading step against the local stack (FB4, D245). A scripted model stands in for Claude; the file, the
// profile row, the audit log and the team alert are real. Fictional CV only.
import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ScriptedLlm } from "@app/agents";
import type { OpsAlert } from "@app/integrations/ops";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../supabase/tests/helpers";
import { blankPdf, syntheticPdf } from "../../packages/docs/test/fixtures";
import { CV_READING_FAILED, cvReadingCrashed, leftOutMessage, parseCv } from "../src/cv";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let userId: string;
let path: string;
let scan: string;
const alerts: OpsAlert[] = [];
const ops = { send: async (a: OpsAlert) => (alerts.push(a), { delivered: true }) };
const profile = async () => (await pgc.query(`select cv_status, cv_error, cv_json from profiles where user_id=$1`, [userId])).rows[0];
const audit = async (action: string) => (await pgc.query(`select after_json from audit_log where subject_user_id=$1 and action=$2 order by created_at desc`, [userId, action])).rows;

const bullet = (text: string) => ({ text, category: "other" as const, ats_keywords: [], weight: 0.5 });
const faithful = () => ({
  name: "Asha Rao",
  headline: "Senior Product Manager",
  summary: null,
  location: "Bengaluru",
  roles: [
    {
      employer: "Example Payments Pvt Ltd",
      title: "Senior Product Manager",
      start: "2021-03",
      end: "present",
      location: null,
      bullets: [
        bullet("Led checkout redesign that lifted conversion by 18% across 2.4M monthly users."),
        bullet("Built a merchant onboarding flow that cut time to first transaction from 9 days to 3 days."),
        bullet("Managed a team of 6 product managers and 2 designers."),
      ],
    },
    {
      employer: "Example Retail Tech",
      title: "Product Manager",
      start: "2017-06",
      end: "2021-02",
      location: null,
      bullets: [bullet("Launched a loyalty program that reached 400k members in 12 months."), bullet("Reduced refund handling cost by 30% through self-serve returns.")],
    },
  ],
  education: [{ institution: "Example Institute of Management", qualification: "MBA", year: "2017" }],
  skills: [],
  awards: [],
  industries: ["payments"],
  seniority: "senior_ic",
  years_experience: 9,
});
const INVENTED = "Won a national award for innovation leadership excellence.";

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  userId = await createUser(pgc, "cvread");
  path = `${userId}/cv-1.pdf`;
  scan = `${userId}/cv-2.pdf`;
  expect((await db.storage.from("cvs").upload(path, await syntheticPdf(), { contentType: "application/pdf", upsert: true })).error).toBeNull();
  expect((await db.storage.from("cvs").upload(scan, await blankPdf(), { contentType: "application/pdf", upsert: true })).error).toBeNull();
});
beforeEach(async () => {
  alerts.length = 0;
  await pgc.query(`delete from audit_log where subject_user_id=$1`, [userId]);
  await pgc.query(`update profiles set cv_path=$2, cv_status='parsing', cv_error=null, cv_json=null where user_id=$1`, [userId, path]);
});
afterAll(async () => {
  await db.storage.from("cvs").remove([path, scan]);
  await pgc.query(`delete from auth.users where id=$1`, [userId]);
  await pgc.end();
});

describe("reading an uploaded CV (FB4, D245)", () => {
  it("saves a faithful reading with nothing to tell the user and no alert", async () => {
    const r = await parseCv({ db, llm: new ScriptedLlm({ A1: [faithful()] }), ops }, userId, path);
    expect(r).toEqual({ ok: true, roles: 2 });
    const p = await profile();
    expect(p.cv_status).toBe("parsed");
    expect(p.cv_error).toBeNull();
    expect(p.cv_json.roles.map((x: { bullets: unknown[] }) => x.bullets.length)).toEqual([3, 2]);
    expect(alerts).toEqual([]);
  });

  it("keeps the CV when one line cannot be matched: leaves the line out, tells the user which, records it and alerts the team", async () => {
    const off = () => {
      const o = faithful();
      o.roles[0]!.bullets.push(bullet(INVENTED));
      return o;
    };
    const r = await parseCv({ db, llm: new ScriptedLlm({ A1: [off(), off()] }), ops }, userId, path);
    expect(r).toEqual({ ok: true, roles: 2 });
    const p = await profile();
    expect(p.cv_status).toBe("parsed");
    expect(JSON.stringify(p.cv_json)).not.toContain("national award");
    expect(p.cv_json.roles.map((x: { bullets: unknown[] }) => x.bullets.length)).toEqual([3, 2]);
    // The user is told what was left out, in plain words.
    expect(p.cv_error).toBe(
      `We left out one part of your CV because we could not match it word for word to your file. Left out: a line under Senior Product Manager, Example Payments Pvt Ltd: "${INVENTED}" Everything else is below.`,
    );
    // The record keeps the detail; the alert carries the count and the user, never text from the CV.
    expect((await audit("cv.parse_repaired"))[0].after_json.left_out).toHaveLength(1);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ level: "info", kind: "cv_parse_repaired", details: { userId, leftOut: 1 } });
    expect(JSON.stringify(alerts)).not.toContain("national award");
    expect(JSON.stringify(alerts)).not.toContain("Example Payments");
  });

  it("fails the reading when most of it cannot be matched, says the fault is ours, and alerts the team", async () => {
    const wrong = () => {
      const o = faithful();
      o.roles.forEach((role) => role.bullets.forEach((b, i) => (b.text = `Invented result number ${i} about quantum blockchain synergy.`)));
      return o;
    };
    const r = await parseCv({ db, llm: new ScriptedLlm({ A1: [wrong(), wrong()] }), ops }, userId, path);
    expect(r).toEqual({ ok: false, error: CV_READING_FAILED });
    const p = await profile();
    expect(p).toMatchObject({ cv_status: "failed", cv_error: CV_READING_FAILED, cv_json: null });
    // No promise that a person will look at it, and no blame on the file.
    expect(CV_READING_FAILED).not.toMatch(/person will check|cleaner file/i);
    expect(CV_READING_FAILED).toMatch(/on our side/);
    expect((await audit("cv.parse_failed"))[0].after_json.error).toContain("A1 needs human review");
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({ level: "warning", kind: "cv_parse_failed", details: { userId, reason: "checks" } });
    expect(JSON.stringify(alerts)).not.toContain("quantum");
  });

  it("treats a model that cannot be reached as our fault too", async () => {
    const down = { structured: async () => Promise.reject(new Error("upstream 529")) };
    const r = await parseCv({ db, llm: down as never, ops }, userId, path);
    expect(r).toEqual({ ok: false, error: CV_READING_FAILED });
    expect((await profile()).cv_status).toBe("failed");
    expect(alerts[0]).toMatchObject({ kind: "cv_parse_failed", details: { userId, reason: "error" } });
  });

  it("tells the user what to upload instead when the file is a scan, without an alert", async () => {
    await pgc.query(`update profiles set cv_path=$2 where user_id=$1`, [userId, scan]);
    const r = await parseCv({ db, llm: new ScriptedLlm({ A1: [faithful()] }), ops }, userId, scan);
    expect(r.ok).toBe(false);
    const p = await profile();
    expect(p.cv_status).toBe("failed");
    expect(p.cv_error).toMatch(/scan or image/);
    expect(p.cv_error).toMatch(/Upload the original PDF or a Word file/);
    expect(alerts).toEqual([]);
  });

  it("a reading that crashed after its retries does not stay on 'reading': it fails with our message and an alert", async () => {
    await cvReadingCrashed({ db, ops }, userId, path, new Error("worker ran out of memory"));
    expect(await profile()).toMatchObject({ cv_status: "failed", cv_error: CV_READING_FAILED });
    expect(alerts[0]).toMatchObject({ kind: "cv_parse_failed", details: { userId, reason: "crash" } });
    expect((await audit("cv.parse_failed"))[0].after_json.error).toContain("out of memory");
  });

  it("a crash report for a file the user has since replaced changes nothing", async () => {
    await pgc.query(`update profiles set cv_path=$2, cv_status='parsing' where user_id=$1`, [userId, scan]);
    await cvReadingCrashed({ db, ops }, userId, path, new Error("late failure of the older file"));
    expect(await profile()).toMatchObject({ cv_status: "parsing", cv_error: null });
    expect(alerts).toEqual([]);
  });

  it("words the left-out note for one part, several parts and a long list", () => {
    expect(leftOutMessage(['the job "Founding Team, Imaginary Corp"'])).toBe(
      'We left out one part of your CV because we could not match it word for word to your file. Left out: the job "Founding Team, Imaginary Corp". Everything else is below.',
    );
    const many = leftOutMessage(Array.from({ length: 7 }, (_, i) => `a line under Lead, Acme: "Line ${i + 1}."`));
    expect(many).toMatch(/^We left out 7 parts of your CV because we could not match them word for word/);
    expect(many).toContain('"Line 5."; and 2 more. Everything else is below.');
    expect(many).not.toContain("Line 6");
  });
});
