import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OPT_OUT_LINE } from "@app/core";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../../supabase/tests/helpers";
import { defendItChecklist, editAssignment, editMessage, type Slots } from "../lib/edits";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let owner: string, other: string, msgId: string, sentId: string, asgId: string;
const tag = Date.now().toString(36);
const slots: Slots = {
  title: "Shorter signup", problem_statement: "Signup has 6 steps.", why_it_matters: "People drop off.", move_1: "Cut to email only.",
  move_2: "Ask later.", move_3: "Measure weekly.", matching_win: "Cut onboarding from 9 days to 3 days.", opening_question: "Which step loses most?",
};
const citations = [{ claim_id: "c1", text: "Reviews mention a 6-step signup.", source_url: "https://reviews.test/1", observed_at: "2026-09-01" }];

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  owner = await createUser(pgc, "ed");
  other = await createUser(pgc, "ed2");
  const camp = (await pgc.query(`insert into campaigns (user_id, state) values ($1,'active') returning id`, [owner])).rows[0].id;
  const company = (await pgc.query(`insert into companies (domain, name) values ($1,'Acme') returning id`, [`edit-${tag}.test`])).rows[0].id;
  const uc = (await pgc.query(`insert into user_companies (campaign_id, company_id, status) values ($1,$2,'await_g3') returning id`, [camp, company])).rows[0].id;
  const contact = (await pgc.query(`insert into contacts (company_id, name, title) values ($1,'Ann','VP') returning id`, [company])).rows[0].id;
  msgId = (await pgc.query(`insert into outreach_messages (user_company_id, contact_id, kind, subject, body, status, released_to_user) values ($1,$2,'initial','Hi','Body\n\n${OPT_OUT_LINE}','draft',true) returning id`, [uc, contact])).rows[0].id;
  sentId = (await pgc.query(`insert into outreach_messages (user_company_id, contact_id, kind, subject, body, status, released_to_user) values ($1,$2,'follow_up_1','Re','x','sent',true) returning id`, [uc, contact])).rows[0].id;
  const body = { template_id: "t", slots, citations, markdown: Object.values(slots).join("\n"), word_count: 40 };
  asgId = (await pgc.query(`insert into assignments (user_company_id, version, template_id, body_json, prompt_version, status, released_to_user) values ($1,1,'t',$2,'a8-v1','ready',true) returning id`, [uc, body])).rows[0].id;
});
afterAll(async () => {
  await pgc.query(`delete from auth.users where id = any($1)`, [[owner, other]]);
  await pgc.query(`delete from companies where domain=$1`, [`edit-${tag}.test`]);
  await pgc.end();
});

describe("draft edits (3.3)", () => {
  it("edits an unsent email, keeps the opt-out line and records a diff", async () => {
    expect((await editMessage(db, other, msgId, { subject: "x", body: "y" })).status).toBe(404);
    expect((await editMessage(db, owner, msgId, { subject: "Hello Ann", body: "A shorter, sharper body." })).status).toBe(200);
    const m = await pgc.query(`select subject, body from outreach_messages where id=$1`, [msgId]);
    expect(m.rows[0].subject).toBe("Hello Ann");
    expect(m.rows[0].body.endsWith(OPT_OUT_LINE)).toBe(true);
    const e = await pgc.query(`select entity, diff_json from draft_edits where entity_id=$1`, [msgId]);
    expect(e.rows[0].entity).toBe("outreach_message");
    expect(e.rows[0].diff_json.some((o: { op: string }) => o.op === "+")).toBe(true);
    expect((await editMessage(db, owner, sentId, { subject: "a", body: "b" })).status).toBe(409);
  });

  it("creates a new assignment version from edited sections, rejects pages over one page", async () => {
    expect((await editAssignment(db, owner, asgId, { ...slots, move_1: "word ".repeat(460) })).status).toBe(400);
    const r = await editAssignment(db, owner, asgId, { ...slots, move_1: "Cut signup to email and password only." });
    expect(r.status).toBe(200);
    const rows = await pgc.query(`select version, status, file_path, body_json->'slots'->>'move_1' as m1 from assignments where id = any($1) order by version`, [[asgId, (r.body as { id: string }).id]]);
    expect(rows.rows).toEqual([
      { version: 1, status: "superseded", file_path: null, m1: "Cut to email only." },
      { version: 2, status: "ready", file_path: null, m1: "Cut signup to email and password only." },
    ]);
    expect((await editAssignment(db, owner, asgId, slots)).status).toBe(409);
    expect((await editAssignment(db, other, (r.body as { id: string }).id, slots)).status).toBe(404);
  });

  it("builds the defend-it checklist from the assignment's own sources", () => {
    const items = defendItChecklist({ slots, citations });
    expect(items[0]).toContain("reviews.test, 2026-09-01");
    expect(items.some((i) => i.includes("9 days to 3 days"))).toBe(true);
  });
});
