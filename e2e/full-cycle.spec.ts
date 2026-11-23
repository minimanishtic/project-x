// BUILD_PLAN 2.9: sign up, pay (local test mode), Gates 1 to 5, mark sent, mark reply. Real browser, real local
// Supabase (GoTrue + Mailpit + Postgres + Storage), local worker with the offline demo model.
import { expect, test, type Page } from "@playwright/test";
import { createAccount, shot } from "./helpers";
import pg from "pg";
import { syntheticPdf } from "../packages/docs/test/fixtures";

const email = `e2e-${Date.now()}@test.local`;

/** Reloads a page until the locator shows up (background work runs in the local worker). */
async function reloadUntil(page: Page, path: string, text: string | RegExp, minutes = 3) {
  const end = Date.now() + minutes * 60_000;
  for (;;) {
    await page.goto(path);
    // Pages stream in behind loading.tsx, so give the content a moment instead of checking instantly.
    if (await page.getByText(text).first().waitFor({ state: "visible", timeout: 5000 }).then(() => true, () => false)) return;
    if (Date.now() > end) throw new Error(`timed out waiting for "${text}" on ${path}`);
    await page.waitForTimeout(2000);
  }
}

/** Clicks a button and waits for its API call to succeed, so a following navigation cannot cancel it. */
async function clickAndWait(page: Page, button: string | RegExp, api: RegExp) {
  const done = page.waitForResponse((r) => api.test(new URL(r.url()).pathname) && r.request().method() === "POST", { timeout: 180_000 });
  await page.getByRole("button", { name: button }).first().click();
  const res = await done;
  if (res.status() >= 300) throw new Error(`${button} -> ${res.url()} ${res.status()}: ${await res.text().catch(() => "")}`);
}

test("full cycle in the browser", async ({ page }) => {
  // Sign up with an email and a password: no email step (D239).
  await createAccount(page, email);
  await shot(page, "03-setup-start");

  // This e2e user skips the concierge hold (tested separately), so drafts reach the browser without an admin.
  const db = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL });
  await db.connect();
  await db.query(`update profiles set concierge=false where email=$1`, [email]);
  // Earlier runs of this test leave "contacted" records on the demo contacts: they outlive the deleted test user
  // (D224), and the product rule "contacted by a user in the last 30 days" then blocks both demo contacts, so the
  // company ends as "No contact available this cycle". Clear this test's own leftovers before starting.
  await db.query(
    `delete from contact_touches t using contacts c, companies co
     where c.id = t.contact_id and co.id = c.company_id and co.name like '%[DEMO]'
       and (t.user_id is null or t.user_id in (select id from auth.users where email like 'e2e-%@test.local'))`,
  );

  // Gate 1 inputs in the onboarding order (D139): payment, CV, preferences, start.
  await clickAndWait(page, "Activate local test subscription", /^\/api\/dev\/test-subscription$/);
  await expect(page.getByText("Active. Cancel anytime from settings.")).toBeVisible();
  // Wait for the browser to finish uploading and request parsing before reloading (a reload would cancel it).
  const parseRequested = page.waitForResponse((r) => r.url().endsWith("/api/cv/parse") && r.status() === 202, { timeout: 180_000 });
  await page.locator("input#cv").setInputFiles({ name: "cv.pdf", mimeType: "application/pdf", buffer: Buffer.from(await syntheticPdf()) });
  await parseRequested;
  await reloadUntil(page, "/onboarding", "Example Payments Pvt Ltd");
  await page.getByLabel("Industries you want").fill("fintech");
  await shot(page, "04-setup-cv-and-preferences");
  await clickAndWait(page, "Save preferences", /^\/api\/profile$/);
  await clickAndWait(page, "Start my search", /^\/api\/campaigns$/);
  await expect(page).toHaveURL(/\/app$/);

  // Gate 1: confirm.
  await reloadUntil(page, "/app", "Confirm profile and start");
  await shot(page, "05-dashboard-confirm-profile");
  await clickAndWait(page, "Confirm profile and start", /\/decision$/);

  // Gate 2: approve the top company, skip the rest with a reason.
  await reloadUntil(page, "/app/shortlist", /Approve \d+ and skip/);
  await shot(page, "06-shortlist");
  const skips = page.getByRole("button", { name: "Not interested" });
  const n = await skips.count();
  for (let i = 1; i < n; i++) await skips.nth(i).click();
  await clickAndWait(page, /Approve 1 and skip/, /\/decision$/);

  // Gate 3: approve the assignment.
  await reloadUntil(page, "/app", "Review a brief");
  await shot(page, "07-dashboard-review-queue");
  await page.getByRole("link", { name: "Review a brief" }).click();
  // PMM brief layout (kb_brief): the brief plus a short note (D143).
  await expect(page.getByText("Note to send with the brief")).toBeVisible();
  await shot(page, "08-company-brief");
  await clickAndWait(page, "Approve this assignment", /\/decision$/);

  // Gate 4: roles and CV.
  await reloadUntil(page, "/app", "Approve roles and a CV");
  await page.getByRole("link", { name: "Approve roles and a CV" }).click();
  await expect(page.getByText("CV (PDF)")).toBeVisible();
  await shot(page, "09-roles-and-cv");
  await clickAndWait(page, "Approve CVs and continue", /\/decision$/);

  // Gate 5: the queue says "messages" since D212, because a message can be an email or a LinkedIn note. The demo run
  // keeps the email stub (contactSourceFor), so these are emails; addresses become visible only now.
  await reloadUntil(page, "/app", "Approve messages");
  await page.getByRole("link", { name: "Approve messages" }).click();
  await expect(page.getByText(/@example\.com/).first()).toBeVisible();
  await shot(page, "10-messages-to-approve");
  await clickAndWait(page, /Approve \d+ email/, /\/decision$/);

  // Copy-to-send: mark sent, then record a reply.
  await expect(page.getByRole("button", { name: "I sent it" }).first()).toBeVisible();
  await clickAndWait(page, "I sent it", /\/mark-sent$/);
  await expect(page.getByText("Got a reply?").first()).toBeVisible();
  await shot(page, "11-messages-sent");
  await page.goto("/app/pipeline");
  await shot(page, "12-pipeline");
  await clickAndWait(page, "interested", /^\/api\/replies\//);
  await expect(page.getByText("Reply: interested")).toBeVisible();

  // Dashboard counts effort, and replies as a plain count (D166).
  await page.goto("/app");
  await expect(page.locator("p", { hasText: /^Replies$/ }).locator("xpath=following-sibling::p[1]")).toHaveText("1");
  await expect(page.getByText(/reply rate/i)).toHaveCount(0);
  await shot(page, "13-dashboard-after-a-reply");
  if (process.env.SCREENS) {
    await page.goto("/app/settings");
    await shot(page, "14-settings");
    // The menu on a phone.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.getByRole("link", { name: "Pipeline" })).toBeVisible();
    await page.screenshot({ path: `${process.env.SCREENS}/15-menu-phone.png`, caret: "initial" });
  }

  await db.query(`delete from auth.users where email=$1`, [email]);
  await db.end();
});
