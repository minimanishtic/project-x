// D237: the note on a LinkedIn invitation is the user's choice. The page asks whether their LinkedIn account is free
// or Premium, and each invitation has a tick box with a tooltip. The demo run writes emails, not LinkedIn messages,
// so this test puts a company at the last review step with LinkedIn drafts straight into the database.
import { expect, test } from "@playwright/test";
import pg from "pg";
import { signInLink } from "./helpers";

const stamp = Date.now();
const email = `e2e-note-${stamp}@test.local`;
const NOTE = "Hi Dana, I am Jordan Ellis, a Senior Product Marketing Manager. We share an interest in B2B marketing, and I would like to connect.";

test("LinkedIn invitations: free or Premium, a tick box for each note, and a tooltip that says why", async ({ page }) => {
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
  const company = await one(`insert into companies (domain, name) values ($1,'Acme Analytics') returning id`, [`e2e-note-${stamp}.test`]);
  const uc = await one(`insert into user_companies (campaign_id, company_id, status) values ($1,$2,'await_g5') returning id`, [campaign, company]);
  const contact = await one(`insert into contacts (company_id, name, title, linkedin_url, source) values ($1,'Dana Reyes','Head of Product Marketing',$2,'linkedin') returning id`, [company, `https://www.linkedin.com/in/dana-${stamp}`]);
  const msg = (kind: string, body: string) =>
    one(`insert into outreach_messages (user_company_id, contact_id, kind, channel, body, status, released_to_user) values ($1,$2,$3,'linkedin',$4,'draft',true) returning id`, [uc, contact, kind, body]);
  const noteId = await msg("initial", NOTE);
  await msg("follow_up_1", "Thanks for connecting, Dana. The brief below is my take.");
  await msg("follow_up_2", "One more point from the brief.");
  await db.query(`insert into gates (campaign_id, user_company_id, kind, token_id, status, ready_at) values ($1,$2,'g5',$3,'waiting',now())`, [campaign, uc, `e2e-note-${stamp}`]);
  const choice = async () => (await db.query(`select with_note from outreach_messages where id=$1`, [noteId])).rows[0].with_note;

  // First visit: the account is not known, so the page asks, and the invitation starts without its note.
  await page.goto(`/app/company/${uc}/outreach`);
  await expect(page.getByText("Is your LinkedIn account free or Premium?")).toBeVisible();
  const box = page.getByRole("checkbox", { name: "Send this invitation with a note" });
  await expect(box).not.toBeChecked();
  await expect(page.getByText("This invitation goes without a note.")).toBeVisible();
  await expect(page.getByText(NOTE)).toHaveCount(0);

  // The tooltip says why this is a choice.
  await page.getByRole("button", { name: "Why is this a choice?" }).click();
  await expect(page.getByRole("tooltip")).toContainText("A free LinkedIn account can add a note to only a few invitations a month");

  // Premium: invitations go with their note unless unticked.
  await page.getByRole("button", { name: "Premium", exact: true }).click();
  await expect(page.getByText("Your LinkedIn account: Premium.")).toBeVisible();
  await expect(box).toBeChecked();
  await expect(page.getByText(NOTE)).toBeVisible();
  expect(await choice()).toBeNull(); // still following the account: the user has not ticked anything

  // Unticking one invitation is the user's own choice and is kept.
  await box.uncheck();
  await expect(page.getByText("This invitation goes without a note.")).toBeVisible();
  await expect.poll(choice).toBe(false);
  await page.reload();
  await expect(box).not.toBeChecked();

  // Changing the account to Free does not override a choice the user made; ticking brings the note back.
  await page.getByRole("button", { name: "Change" }).click();
  await page.getByRole("button", { name: "Free", exact: true }).click();
  await expect(page.getByText("Your LinkedIn account: Free.")).toBeVisible();
  await box.check();
  await expect(page.getByText(NOTE)).toBeVisible();
  await expect.poll(choice).toBe(true);

  // On a phone the open tooltip stays inside the screen: the page does not scroll sideways.
  await page.setViewportSize({ width: 390, height: 800 });
  await page.getByRole("button", { name: "Why is this a choice?" }).click();
  await expect(page.getByRole("tooltip")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await page.setViewportSize({ width: 1280, height: 720 });

  // The approve button speaks of invitations, with or without a note.
  await expect(page.getByRole("button", { name: /Approve 1 invitation/ })).toBeVisible();
  expect(problems).toEqual([]);

  await db.query(`delete from auth.users where email=$1`, [email]);
  await db.query(`delete from companies where id=$1`, [company]);
  await db.end();
});
