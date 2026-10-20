import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OPT_OUT_LINE } from "@app/core";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../../supabase/tests/helpers";
import { defendItChecklist, editAssignment, editMessage, type Slots } from "../lib/edits";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let owner: string, other: string, admin: string, msgId: string, sentId: string, asgId: string, briefId: string, heldId: string;
const tag = Date.now().toString(36);
const slots: Slots = {
  title: "Shorter signup", problem_statement: "Signup has 6 steps.", why_it_matters: "People drop off.", move_1: "Cut to email only.",
  move_2: "Ask later.", move_3: "Measure weekly.", matching_win: "Cut onboarding from 9 days to 3 days.", opening_question: "Which step loses most?",
};
const words = (n: number) => Array.from({ length: n }, () => "word").join(" ");
const briefSlots: Slots = {
  headline: "Acme EMEA: the proof exists", why_now: words(40), what_you_do_well: words(80), what_i_see: words(280),
  hypotheses: "| Hypothesis | Basis |\n|---|---|\n| " + words(150) + " | pages |", sample_asset: words(180), questions: words(50), who_i_am: "Cut onboarding from 9 days to 3 days.",
};
const citations = [{ claim_id: "c1", text: "Reviews mention a 6-step signup.", source_url: "https://reviews.test/1", observed_at: "2026-09-01" }];

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  owner = await createUser(pgc, "ed");
  other = await createUser(pgc, "ed2");
  admin = await createUser(pgc, "ed-admin");
  const camp = (await pgc.query(`insert into campaigns (user_id, state) values ($1,'active') returning id`, [owner])).rows[0].id;
  const company = (await pgc.query(`insert into companies (domain, name) values ($1,'Acme') returning id`, [`edit-${tag}.test`])).rows[0].id;
  const uc = (await pgc.query(`insert into user_companies (campaign_id, company_id, status) values ($1,$2,'await_g3') returning id`, [camp, company])).rows[0].id;
  const contact = (await pgc.query(`insert into contacts (company_id, name, title) values ($1,'Ann','VP') returning id`, [company])).rows[0].id;
  msgId = (await pgc.query(`insert into outreach_messages (user_company_id, contact_id, kind, subject, body, status, released_to_user) values ($1,$2,'initial','Hi','Body\n\n${OPT_OUT_LINE}','draft',true) returning id`, [uc, contact])).rows[0].id;
  sentId = (await pgc.query(`insert into outreach_messages (user_company_id, contact_id, kind, subject, body, status, released_to_user) values ($1,$2,'follow_up_1','Re','x','sent',true) returning id`, [uc, contact])).rows[0].id;
  const body = { template_id: "t", slots, citations, markdown: Object.values(slots).join("\n"), word_count: 40 };
  const company2 = (await pgc.query(`insert into companies (domain, name) values ($1,'Beta') returning id`, [`edit2-${tag}.test`])).rows[0].id;
  const uc2 = (await pgc.query(`insert into user_companies (campaign_id, company_id, status) values ($1,$2,'await_g3') returning id`, [camp, company2])).rows[0].id;
  const brief = {
    layout: "kb_brief", template_id: "pmm_brief", slots: briefSlots, note: words(40), limits: { min_words: 800, max_words: 1000, note_max_words: 100 },
    loom: "optional_user_recorded", citations, word_count: 830,
    headings: { why_now: "Your posting lands as deadlines bite", what_you_do_well: "w", what_i_see: "The proof is not on the page", hypotheses: "h", sample_asset: "s", questions: "q", who_i_am: "i" },
    markdown: "## The proof is not on the page\n" + Object.values(briefSlots).join("\n"),
  };
  briefId = (await pgc.query(`insert into assignments (user_company_id, version, template_id, body_json, prompt_version, status, released_to_user) values ($1,1,'pmm_brief',$2,'a8-brief-v1','ready',true) returning id`, [uc2, brief])).rows[0].id;
  const company3 = (await pgc.query(`insert into companies (domain, name) values ($1,'Gamma') returning id`, [`edit3-${tag}.test`])).rows[0].id;
  const uc3 = (await pgc.query(`insert into user_companies (campaign_id, company_id, status) values ($1,$2,'await_g3') returning id`, [camp, company3])).rows[0].id;
  heldId = (await pgc.query(`insert into assignments (user_company_id, version, template_id, body_json, prompt_version, status, released_to_user) values ($1,1,'t',$2,'a8-v1','admin_review',false) returning id`, [uc3, body])).rows[0].id;
  asgId = (await pgc.query(`insert into assignments (user_company_id, version, template_id, body_json, prompt_version, status, released_to_user) values ($1,1,'t',$2,'a8-v1','ready',true) returning id`, [uc, body])).rows[0].id;
});
afterAll(async () => {
  await pgc.query(`delete from auth.users where id = any($1)`, [[owner, other, admin]]);
  await pgc.query(`delete from companies where domain = any($1)`, [[`edit-${tag}.test`, `edit2-${tag}.test`, `edit3-${tag}.test`]]);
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

  it("edits a KB brief and its note within the engine's limits (D113)", async () => {
    expect((await editAssignment(db, owner, briefId, { ...briefSlots, sample_asset: words(400) })).status).toBe(400);
    expect((await editAssignment(db, owner, briefId, briefSlots, words(120))).status).toBe(400);
    expect((await editAssignment(db, owner, briefId, { ...briefSlots, headline: "" })).status).toBe(400);
    const r = await editAssignment(db, owner, briefId, { ...briefSlots, headline: "Acme EMEA: show the proof you already have" }, "A shorter note.");
    expect(r.status).toBe(200);
    const row = (await pgc.query(`select body_json from assignments where id=$1`, [(r.body as { id: string }).id])).rows[0].body_json;
    expect(row.layout).toBe("kb_brief");
    expect(row.slots.headline).toBe("Acme EMEA: show the proof you already have");
    expect(row.note).toBe("A shorter note.");
    expect(row.limits.max_words).toBe(1000);
    expect(defendItChecklist(row).some((i) => i.includes("9 days to 3 days"))).toBe(true);
    // Headings (D120): editable, never empty, and the markdown follows.
    const id2 = (r.body as { id: string }).id;
    expect((await editAssignment(db, owner, id2, row.slots, undefined, { what_i_see: " " })).status).toBe(400);
    const r2 = await editAssignment(db, owner, id2, row.slots, undefined, { what_i_see: "Your EMEA proof sits in stories, not on the page" });
    expect(r2.status).toBe(200);
    const row2 = (await pgc.query(`select body_json from assignments where id=$1`, [(r2.body as { id: string }).id])).rows[0].body_json;
    expect(row2.headings.what_i_see).toBe("Your EMEA proof sits in stories, not on the page");
    expect(row2.markdown).toContain("## Your EMEA proof sits in stories, not on the page\n");
    expect(row2.note).toBe("A shorter note.");
  });

  it("builds the defend-it checklist from the assignment's own sources", () => {
    const items = defendItChecklist({ slots, citations });
    expect(items[0]).toContain("reviews.test, 2026-09-01");
    expect(items.some((i) => i.includes("9 days to 3 days"))).toBe(true);
  });
});

describe("admin edit of a held assignment (C5)", () => {
  it("is refused to the user while the draft is held", async () => {
    expect((await editAssignment(db, owner, heldId, slots)).status).toBe(404);
  });

  it("saves a new version that stays held, audits it and records no user edit", async () => {
    const r = await editAssignment(db, owner, heldId, { ...slots, move_1: "Cut signup to email only, then ask for the rest." }, undefined, undefined, { adminId: admin });
    expect(r.status).toBe(200);
    const id = (r.body as { id: string }).id;
    const rows = await pgc.query(`select id, status, released_to_user, prompt_version, body_json from assignments where id = any($1) order by version`, [[heldId, id]]);
    expect(rows.rows.map((x) => [x.status, x.released_to_user])).toEqual([["superseded", false], ["admin_review", false]]);
    expect(rows.rows[1].prompt_version).toBe("a8-v1+admin-edit");
    expect(rows.rows[1].body_json.slots.move_1).toBe("Cut signup to email only, then ask for the rest.");
    const a = await pgc.query(`select actor_id, subject_user_id, action from audit_log where entity_id=$1`, [id]);
    expect(a.rows[0]).toEqual({ actor_id: admin, subject_user_id: owner, action: "assignment.admin_edit" });
    expect((await pgc.query(`select 1 from draft_edits where entity_id=$1`, [id])).rowCount).toBe(0);
  });

  it("refuses an admin edit of a released assignment", async () => {
    const live = (await pgc.query(`select id from assignments where user_company_id=(select user_company_id from assignments where id=$1) and status='ready' and released_to_user`, [asgId])).rows[0].id;
    const r = await editAssignment(db, owner, live, slots, undefined, undefined, { adminId: admin });
    expect(r).toEqual({ status: 409, body: { error: "Only drafts held for review can be edited here." } });
  });
});
