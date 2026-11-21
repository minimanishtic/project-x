// Found on staging, 2026-11-21: signed in as one account, Manish signed out on the sign-in page and asked for a link
// to another address, and saw the top-level error page ("Something went wrong"). This walks the same steps.
import { expect, test } from "@playwright/test";
import { signInLink } from "./helpers";

const stamp = Date.now();
const first = `e2e-switch-a-${stamp}@test.local`;
const second = `e2e-switch-b-${stamp}@test.local`;

test("sign out on the sign-in page, then ask for a link to another address", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") problems.push(`console: ${m.text()}`); });
  page.on("response", (r) => { if (r.status() >= 500) problems.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });

  // Sign in as the first account.
  await page.goto("/login");
  await page.getByLabel("Email").fill(first);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByRole("status")).toContainText(`Check ${first}`);
  await page.goto(await signInLink(first));
  await expect(page).toHaveURL(/\/onboarding/);

  // Come back to the site the way a returning user does: open the home page and follow its "Start" link. That is a
  // move inside the app, not a fresh page load, and in a production build the sign-in page is fetched ahead of the click.
  await page.goto("/");
  await page.getByRole("link", { name: "Start", exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByText(`You are signed in as ${first}`)).toBeVisible();

  // Sign out there, then ask for a link to the second address.
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText("You are signed in as")).toHaveCount(0);
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
  await page.getByLabel("Email").fill(second);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText(`Check ${second}`);

  // The second link signs the second account in.
  await page.goto(await signInLink(second));
  await expect(page).toHaveURL(/\/onboarding/);
  await page.goto("/login");
  await expect(page.getByText(`You are signed in as ${second}`)).toBeVisible();
  expect(problems.filter((p) => !p.includes("favicon"))).toEqual([]);
});

test("a mistyped address after signing out asks before sending", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") problems.push(`console: ${m.text()}`); });
  page.on("response", (r) => { if (r.status() >= 500) problems.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });
  const mine = `e2e-switch-c-${stamp}@test.local`;
  const typed = `e2e-switch-d-${stamp}@gmai.com`;
  const meant = `e2e-switch-d-${stamp}@gmail.com`;

  await page.goto("/login");
  await page.getByLabel("Email").fill(mine);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByRole("status")).toContainText(`Check ${mine}`);
  await page.goto(await signInLink(mine));
  await expect(page).toHaveURL(/\/onboarding/);

  await page.goto("/");
  await page.getByRole("link", { name: "Start", exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText("You are signed in as")).toHaveCount(0);

  // One slip in the mail provider's name: the page asks, and nothing is sent.
  await page.getByLabel("Email").fill(typed);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
  await expect(page.getByText(`Did you mean ${meant}?`)).toBeVisible();
  await page.getByRole("button", { name: `Yes, send it to ${meant}` }).click();
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText(`Check ${meant}`);
  expect(problems.filter((p) => !p.includes("favicon"))).toEqual([]);
});

test("a sign-in link opened in another browser signs in", async ({ page, browser }) => {
  // Found on staging, 2026-11-21: every link Manish asked for in one Chrome window and opened from Gmail in another
  // ended on "That sign-in link did not work". The link was tied to the browser that asked for it.
  const who = `e2e-switch-e-${stamp}@test.local`;
  await page.goto("/login");
  await page.getByLabel("Email").fill(who);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await expect(page.getByRole("status")).toContainText(`Check ${who}`);
  const link = await signInLink(who);

  // Another browser with none of the first one's cookies: the phone, the other Chrome profile, the private window.
  const other = await browser.newContext();
  const elsewhere = await other.newPage();
  await elsewhere.goto(link);
  await expect(elsewhere.getByText("That sign-in link did not work")).toHaveCount(0);
  await expect(elsewhere).toHaveURL(/\/onboarding/);
  await elsewhere.goto("/login");
  await expect(elsewhere.getByText(`You are signed in as ${who}`)).toBeVisible();
  await other.close();
});
