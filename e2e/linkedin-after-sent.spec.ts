// Q71 (D238): what the pages ask after a LinkedIn invitation is marked sent. First "Did they accept?", then the message
// with the brief, and only then "Got a reply?". The demo run writes emails, so this test puts a company past the last
// review step with LinkedIn messages for three people straight into the database.
import { expect, test } from "@playwright/test";
import pg from "pg";
import { signInLink } from "./helpers";

const stamp = Date.now();
const email = `e2e-next-${stamp}@test.local`;
const brief = (first: string) => `Thanks for connecting, ${first}. I wrote a short brief on Acme's positioning: https://example.test/b/${first.toLowerCase()}`;

test("LinkedIn after the invitation: did they accept, the message with the brief, then a reply", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("response", (r) => { if (r.status() >= 500) problems.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });

  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByRole("status")).toContainText(`Check ${email}`);
  await page.goto(await signInLink(email));
  await expect(page).toHaveURL(/\/onboarding/);

  const db = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL });
  await db.connect();
  const one = async (sql: string, args: unknown[]) => (await db.query(sql, args)).rows[0].id as string;
  const userId = await one(`select user_id as id from profiles where email=$1`, [email]);
  const campaign = await one(`insert into campaigns (user_id, state) values ($1,'active') returning id`, [userId]);
  const company = await one(`insert into companies (domain, name) values ($1,'Acme Analytics') returning id`, [`e2e-next-${stamp}.test`]);
  const uc = await one(`insert into user_companies (campaign_id, company_id, status) values ($1,$2,'tracking') returning id`, [campaign, company]);
  /** One person with the invitation, the message for when they accept and the follow-up. */
  async function person(name: string, noteStatus: "approved" | "sent") {
    const first = name.split(" ")[0]!;
    const slug = `${first.toLowerCase()}-${stamp}`;
    const contact = await one(`insert into contacts (company_id, name, title, source, source_ref, linkedin_url) values ($1,$2,'Head of Product Marketing','linkedin',$3,$4) returning id`, [company, name, `linkedin.com/in/${slug}`, `https://www.linkedin.com/in/${slug}`]);
    const row = (kind: string, status: string, body: string, sent: boolean, ready: boolean) =>
      one(
        `insert into outreach_messages (user_company_id, contact_id, kind, channel, body, status, released_to_user, with_note, sent_at, send_via, eligible_at)
         values ($1,$2,$3,'linkedin',$4,$5,true,$6, case when $7 then now() end, case when $7 then 'manual' end, case when $8 then now() end) returning id`,
        [uc, contact, kind, body, status, kind === "initial" ? true : null, sent, ready],
      );
    const sent = noteStatus === "sent";
    const note = await row("initial", noteStatus, `Hi ${first}, I am Jordan Ellis, a Senior Product Marketing Manager. I would like to connect.`, sent, false);
    const message = await row("follow_up_1", "draft", brief(first), false, sent);
    const followUp = await row("follow_up_2", "draft", `One more thought on the brief, ${first}.`, false, false);
    return { note, message, followUp, slug };
  }
  const dana = await person("Dana Reyes", "approved");
  const omar = await person("Omar Haddad", "sent");
  const nia = await person("Nia Park", "sent");
  const statuses = async (p: { note: string; message: string; followUp: string }) =>
    (await db.query(`select kind, status from outreach_messages where id = any($1) order by kind`, [[p.note, p.message, p.followUp]])).rows.map((r) => `${r.kind}:${r.status}`).join(" ");
  const next = (name: string) => page.getByRole("group", { name: `Next step for ${name}` });

  // Dana, on the company's page: once the invitation is marked sent the page asks whether she accepted, not for a reply.
  await page.goto(`/app/company/${uc}/outreach`);
  await page.getByRole("button", { name: "I sent it" }).click();
  await expect(next("Dana Reyes").getByText("Did they accept your invitation?")).toBeVisible();
  await expect(next("Dana Reyes").getByText("Got a reply?")).toHaveCount(0);

  // The Pipeline page asks the same, and its first line speaks of LinkedIn, not of emails.
  await page.goto("/app/pipeline");
  await expect(page.getByText("tell us when they accept")).toBeVisible();
  await expect(page.getByText("on the first email")).toHaveCount(0);
  await expect(next("Dana Reyes").getByText("Did they accept your invitation?")).toBeVisible();
  await expect(next("Dana Reyes").getByText("Got a reply?")).toHaveCount(0);

  // She accepted: the message with the brief shows, to copy and send. Only after it is sent does the page ask for a reply.
  await next("Dana Reyes").getByRole("button", { name: "They accepted: show the message" }).click();
  await expect(next("Dana Reyes").getByText(brief("Dana"))).toBeVisible();
  await expect(next("Dana Reyes").getByRole("button", { name: "Copy message" })).toBeVisible();
  await expect(next("Dana Reyes").getByText("Got a reply?")).toHaveCount(0);
  await next("Dana Reyes").getByRole("button", { name: "I sent it" }).click();
  await expect(next("Dana Reyes").getByText("Got a reply?")).toBeVisible();
  await expect(next("Dana Reyes").getByRole("button", { name: "No reply yet: show follow-up" })).toBeVisible();
  await next("Dana Reyes").getByRole("button", { name: "interested" }).click();
  await expect(next("Dana Reyes").getByText("Reply: interested")).toBeVisible();
  expect(await statuses(dana)).toBe("follow_up_1:sent follow_up_2:cancelled initial:sent");

  // Omar: a reply recorded before the message with the brief went out (an old page, or a direct call) keeps that message.
  const early = await page.request.post(`/api/replies/${omar.note}`, { data: { type: "interested" } });
  expect(early.ok()).toBe(true);
  expect(await statuses(omar)).toBe("follow_up_1:draft follow_up_2:cancelled initial:sent");
  await page.reload();
  await expect(next("Omar Haddad").getByText("Reply: interested")).toBeVisible();
  await expect(next("Omar Haddad").getByText("They replied before your message with the brief went out.")).toBeVisible();
  await next("Omar Haddad").getByRole("button", { name: "Show the message" }).click();
  await expect(next("Omar Haddad").getByText(brief("Omar"))).toBeVisible();

  // Nia said no: nothing more is offered for her, and she goes on the do-not-contact list.
  await next("Nia Park").getByRole("button", { name: "They said no" }).click();
  await expect(next("Nia Park").getByText("Reply: no")).toBeVisible();
  await expect(next("Nia Park").getByText("Did they accept your invitation?")).toHaveCount(0);
  expect(await statuses(nia)).toBe("follow_up_1:cancelled follow_up_2:cancelled initial:sent");
  expect((await db.query(`select count(*)::int n from suppression_list where linkedin_url=$1`, [`linkedin.com/in/${nia.slug}`])).rows[0].n).toBe(1);
  expect(problems).toEqual([]);

  await db.query(`delete from suppression_list where linkedin_url=$1`, [`linkedin.com/in/${nia.slug}`]);
  await db.query(`delete from auth.users where email=$1`, [email]);
  await db.query(`delete from companies where id=$1`, [company]);
  await db.end();
});

// Found in Manish's test on staging (2026-11-23): after "Approve" the page looked unchanged until a manual reload,
// because a background run applies the approval some seconds later.
test("after approving, the page says it is saving and shows the next buttons by itself", async ({ page }) => {
  const mail = `e2e-apply-${stamp}@test.local`;
  await page.goto("/login");
  await page.getByLabel("Email").fill(mail);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByRole("status")).toContainText(`Check ${mail}`);
  await page.goto(await signInLink(mail));
  await expect(page).toHaveURL(/\/onboarding/);

  const db = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL });
  await db.connect();
  const one = async (sql: string, args: unknown[]) => (await db.query(sql, args)).rows[0].id as string;
  const userId = await one(`select user_id as id from profiles where email=$1`, [mail]);
  const campaign = await one(`insert into campaigns (user_id, state) values ($1,'active') returning id`, [userId]);
  const company = await one(`insert into companies (domain, name) values ($1,'Acme Analytics') returning id`, [`e2e-apply-${stamp}.test`]);
  const uc = await one(`insert into user_companies (campaign_id, company_id, status) values ($1,$2,'await_g5') returning id`, [campaign, company]);
  const contact = await one(`insert into contacts (company_id, name, title, source, source_ref, linkedin_url) values ($1,'Dana Reyes','Head of Product Marketing','linkedin',$2,$3) returning id`, [company, `linkedin.com/in/dana-apply-${stamp}`, `https://www.linkedin.com/in/dana-apply-${stamp}`]);
  const note = await one(`insert into outreach_messages (user_company_id, contact_id, kind, channel, body, status, released_to_user, with_note) values ($1,$2,'initial','linkedin','Hi Dana, I would like to connect.','draft',true,true) returning id`, [uc, contact]);
  // The state right after the user pressed "Approve": the decision is saved, the run has not applied it yet.
  await db.query(`insert into gates (campaign_id, user_company_id, kind, token_id, status, ready_at, decided_at, decision_json) values ($1,$2,'g5',$3,'decided',now(),now(),$4)`, [campaign, uc, `e2e-apply-${stamp}`, JSON.stringify({ kind: "g5", messages: [{ messageId: note, action: "approve" }] })]);

  await page.goto(`/app/company/${uc}/outreach`);
  await expect(page.getByRole("status").filter({ hasText: "Saving your approval." })).toBeVisible();
  await expect(page.getByRole("button", { name: "I sent it" })).toHaveCount(0);

  // The run applies the approval; the page shows the button without a reload.
  await db.query(`update outreach_messages set status='approved' where id=$1`, [note]);
  await db.query(`update user_companies set status='tracking' where id=$1`, [uc]);
  await expect(page.getByRole("button", { name: "I sent it" })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("Saving your approval.")).toHaveCount(0);

  await db.query(`delete from auth.users where email=$1`, [mail]);
  await db.query(`delete from companies where id=$1`, [company]);
  await db.end();
});
