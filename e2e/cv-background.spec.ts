// FB4 (D245): the CV is read in the background. Once the file is uploaded the preferences step is open; what the user
// types survives the page's own refreshes; "Start" stays closed until the reading is done and then opens by itself.
// The upload and the real reading are covered by full-cycle.spec.ts. Here the "being read" state is set directly,
// because the local demo reader finishes too fast to do anything in between.
import { expect, test } from "@playwright/test";
import pg from "pg";
import { createAccount, shot } from "./helpers";

const email = `e2e-cvbg-${Date.now()}@test.local`;

/** A read CV in the shape the product stores. Fictional person. */
const READ_CV = {
  name: "Asha Rao",
  headline: "Senior Product Manager",
  summary: null,
  location: "Bengaluru",
  roles: [
    {
      id: "r1",
      employer: "Example Payments Pvt Ltd",
      title: "Senior Product Manager",
      start: "2021-03",
      end: "present",
      location: null,
      bullets: [{ id: "r1-b1-aaaaaa", text: "Managed a team of 6 product managers and 2 designers.", category: "team_leadership", metrics: ["6", "2"], ats_keywords: ["team"], weight: 0.6 }],
    },
  ],
  education: [],
  skills: [],
  awards: [],
  industries: ["payments"],
  seniority: "senior_ic",
  years_experience: 9,
  facts: { employers: ["Example Payments Pvt Ltd"], titles: ["Senior Product Manager"], dates: ["2021-03", "present"], numbers: ["6", "2"] },
};

test("preferences can be filled in and saved while the CV is being read", async ({ page }) => {
  await createAccount(page, email);
  const db = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL });
  await db.connect();
  try {
    const paid = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/dev/test-subscription" && r.request().method() === "POST", { timeout: 180_000 });
    await page.getByRole("button", { name: "Activate local test subscription" }).click();
    expect((await paid).status()).toBeLessThan(300);
    await expect(page.getByText("Active. Cancel anytime from settings.")).toBeVisible();
    const cvStep = page.getByRole("region", { name: "Step 2: Your CV" });
    const prefsStep = page.getByRole("region", { name: "Step 3: Function and preferences" });
    const startStep = page.getByRole("region", { name: "Step 4: Start" });
    // No file yet: preferences wait for the upload, not for the reading.
    await expect(prefsStep).toContainText("After you upload your CV.");

    // A file has been uploaded and is being read.
    const marked = await db.query(`update profiles set cv_path = user_id || '/cv-e2e.pdf', cv_status = 'parsing', cv_error = null where email = $1`, [email]);
    expect(marked.rowCount).toBe(1);
    await page.goto("/onboarding");
    await expect(cvStep.getByRole("status")).toContainText("Uploaded");
    await expect(cvStep.getByRole("status")).toContainText("We are reading your CV in the background");
    await expect(startStep).toContainText("After you save your preferences.");

    // Type into preferences, let the page refresh itself twice, and find the text still there.
    const industries = page.getByLabel("Industries you want");
    await industries.fill("fintech, developer tools");
    for (let i = 0; i < 2; i++) {
      await page.waitForResponse((r) => new URL(r.url()).pathname === "/onboarding" && r.request().method() === "GET" && (r.request().headers()["rsc"] !== undefined || new URL(r.url()).searchParams.has("_rsc")), { timeout: 60_000 });
    }
    await expect(industries).toHaveValue("fintech, developer tools");
    await shot(page, "04b-setup-cv-being-read");

    const saved = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/profile" && r.request().method() === "POST", { timeout: 180_000 });
    await page.getByRole("button", { name: "Save preferences" }).click();
    expect((await saved).status()).toBeLessThan(300);
    // Preferences are saved; only Start waits, and it says for what.
    await expect(startStep).toContainText("When we have finished reading your CV.");
    await expect(page.getByRole("button", { name: "Start my search" })).toHaveCount(0);

    // The reading finishes: the CV appears and Start opens without a reload.
    await db.query(`update profiles set cv_json = $2, cv_status = 'parsed' where email = $1`, [email, JSON.stringify(READ_CV)]);
    await expect(cvStep).toContainText("Example Payments Pvt Ltd");
    await expect(page.getByRole("button", { name: "Start my search" })).toBeVisible();
    await shot(page, "04c-setup-cv-read-start-open");
  } finally {
    await db.end();
  }
});

test("a CV read with parts left out shows which, above the CV", async ({ page }) => {
  const other = `e2e-cvleft-${Date.now()}@test.local`;
  await createAccount(page, other);
  const db = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL });
  await db.connect();
  try {
    const paid = page.waitForResponse((r) => new URL(r.url()).pathname === "/api/dev/test-subscription" && r.request().method() === "POST", { timeout: 180_000 });
    await page.getByRole("button", { name: "Activate local test subscription" }).click();
    expect((await paid).status()).toBeLessThan(300);
    const note = 'We left out one part of your CV because we could not match it word for word to your file. Left out: a line under Senior Product Manager, Example Payments Pvt Ltd: "Won a national award for innovation leadership excellence." Everything else is below.';
    await db.query(`update profiles set cv_path = user_id || '/cv-e2e.pdf', cv_json = $2, cv_status = 'parsed', cv_error = $3 where email = $1`, [other, JSON.stringify(READ_CV), note]);
    await page.goto("/onboarding");
    const cvStep = page.getByRole("region", { name: "Step 2: Your CV" });
    await expect(cvStep.getByRole("status")).toContainText("We left out one part of your CV");
    await expect(cvStep.getByRole("status")).toContainText("Won a national award");
    await expect(cvStep.getByRole("status")).toContainText("try it as a Word (.docx) file");
    await expect(cvStep).toContainText("Managed a team of 6 product managers and 2 designers.");
    await shot(page, "04d-setup-cv-parts-left-out");
  } finally {
    await db.end();
  }
});
