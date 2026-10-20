import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { newBriefToken } from "@app/core";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../../supabase/tests/helpers";
import { briefForToken, parseBrief } from "../lib/brief-link";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let user: string;
let uc: string;
const token = newBriefToken();
const tag = Date.now().toString(36);
const body = (md: string) => JSON.stringify({ layout: "kb_brief", slots: {}, headings: {}, note: "n", citations: [], markdown: md, word_count: 900 });

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  user = await createUser(pgc, "brief");
  await pgc.query(`update profiles set cv_json = '{"name":"Asha Rao"}' where user_id=$1`, [user]);
  const camp = (await pgc.query(`insert into campaigns (user_id) values ($1) returning id`, [user])).rows[0].id;
  const company = (await pgc.query(`insert into companies (domain, name) values ($1,'Acme') returning id`, [`acme-brief-${tag}.test`])).rows[0].id;
  uc = (await pgc.query(`insert into user_companies (campaign_id, company_id, status, brief_token) values ($1,$2,'drafting',$3) returning id`, [camp, company, token])).rows[0].id;
});
afterAll(async () => {
  await pgc.query(`delete from auth.users where id=$1`, [user]);
  await pgc.query(`delete from companies where domain=$1`, [`acme-brief-${tag}.test`]);
  await pgc.end();
});

describe("shared brief page (D158)", () => {
  it("shows nothing for an unknown or malformed token, or while the brief is held", async () => {
    expect(await briefForToken(db, newBriefToken())).toBeNull();
    expect(await briefForToken(db, "../x")).toBeNull();
    await pgc.query(`insert into assignments (user_company_id, version, template_id, body_json, prompt_version, status, released_to_user) values ($1,1,'t',$2,'v','admin_review',false)`, [uc, body("# Held")]);
    expect(await briefForToken(db, token)).toBeNull();
  });

  it("shows the latest released, non-superseded version with the candidate and company names", async () => {
    await pgc.query(`insert into assignments (user_company_id, version, template_id, body_json, prompt_version, status, released_to_user) values ($1,2,'t',$2,'v','ready',true)`, [uc, body("# Version two")]);
    await pgc.query(`insert into assignments (user_company_id, version, template_id, body_json, prompt_version, status, released_to_user) values ($1,3,'t',$2,'v','superseded',true)`, [uc, body("# Old")]);
    expect(await briefForToken(db, token)).toMatchObject({ candidateName: "Asha Rao", companyName: "Acme", markdown: "# Version two", filePath: null });
  });

  it("splits the brief into headings, paragraphs, lists and tables as text", () => {
    const b = parseBrief("# Title\n\n## Why now\nLine one\nline two <script>x</script>\n\n1. a\n2. b\n\n| H1 | H2 |\n|---|---|\n| c | d |\n\nSources: [c1] https://x.test/a");
    expect(b).toEqual([
      { kind: "h1", text: "Title" },
      { kind: "h2", text: "Why now" },
      { kind: "p", text: "Line one line two <script>x</script>" },
      { kind: "ol", items: ["a", "b"] },
      { kind: "table", head: ["H1", "H2"], rows: [["c", "d"]] },
      { kind: "p", text: "Sources: [c1] https://x.test/a" },
    ]);
  });
});
