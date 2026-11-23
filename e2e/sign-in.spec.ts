// Sign-in in a real browser: Google is off locally, so this covers email and password (D239).
// The first test walks the steps that ended on the top-level error page on staging on 2026-11-21 ("Something went
// wrong", Q68): signed in as one account, open the home page, follow "Start", sign out, then use another account.
import { expect, test, type Page } from "@playwright/test";
import { E2E_PASSWORD, createAccount, emailLink, shot, signIn } from "./helpers";

const stamp = Date.now();

/** The form's own message. Next.js keeps a second, empty role="alert" element outside <main> to announce page changes. */
const refusal = (page: Page) => page.getByRole("main").getByRole("alert");

/** Collects what a user would never see but we must: page errors, console errors and server errors. */
function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") problems.push(`console: ${m.text()}`); });
  page.on("response", (r) => { if (r.status() >= 500) problems.push(`${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`); });
  return problems;
}

test("a new account is signed in at once; sign out, then make and use another account", async ({ page }) => {
  const problems = watch(page);
  const first = `e2e-signin-a-${stamp}@test.local`;
  const second = `e2e-signin-b-${stamp}@test.local`;

  if (process.env.SCREENS) {
    for (const [path, name] of [["/", "01-home"], ["/pricing", "01-pricing"], ["/signup", "02-create-account"], ["/login", "02-sign-in"], ["/login/forgot", "02-forgot-password"]] as const) {
      await page.goto(path);
      await shot(page, name);
    }
  }

  // No email step: the new account lands on onboarding.
  await createAccount(page, first);

  // Come back to the site the way a returning user does: open the home page and follow its "Start" link. That is a
  // move inside the app, not a fresh page load, and in a production build the next page is fetched ahead of the click.
  await page.goto("/");
  await page.getByRole("link", { name: "Start", exact: true }).click();
  await expect(page).toHaveURL(/\/signup/);
  await expect(page.getByText(`You are signed in as ${first}`)).toBeVisible();

  // Sign out there, then make the second account.
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByText("You are signed in as")).toHaveCount(0);
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page).toHaveURL(/\/signup/);
  await page.getByLabel("Email").fill(second);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
  await expect(page).toHaveURL(/\/onboarding/);
  await page.goto("/login");
  await expect(page.getByText(`You are signed in as ${second}`)).toBeVisible();

  // Sign out and come back as the first account with its password.
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText("You are signed in as")).toHaveCount(0);
  await signIn(page, first);
  await expect(page).toHaveURL(/\/onboarding/);
  await page.goto("/login");
  await expect(page.getByText(`You are signed in as ${first}`)).toBeVisible();
  expect(problems.filter((p) => !p.includes("favicon"))).toEqual([]);
});

test("a second account on the same address is turned away, and a short password never leaves the page", async ({ page }) => {
  const who = `e2e-signin-c-${stamp}@test.local`;
  await createAccount(page, who);
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText("You are signed in as")).toHaveCount(0);

  await page.goto("/signup");
  await page.getByLabel("Email").fill(who);
  await page.getByLabel("Password", { exact: true }).fill("another password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(refusal(page)).toHaveText("This email already has an account. Sign in instead.");
  // What was typed is still there (it used to be cleared after an error).
  await expect(page.getByLabel("Email")).toHaveValue(who);

  // Seven characters: the browser's own check stops the form, so nothing is asked of the server.
  await page.getByLabel("Email").fill(`e2e-signin-short-${stamp}@test.local`);
  await page.getByLabel("Password", { exact: true }).fill("1234567");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/signup/);
  await expect(page.getByText("At least 8 characters.")).toBeVisible();
  expect(await page.getByLabel("Password", { exact: true }).evaluate((el: HTMLInputElement) => el.validity.tooShort)).toBe(true);
});

test("a mistyped address asks before an account is made", async ({ page }) => {
  const problems = watch(page);
  const typed = `e2e-signin-d-${stamp}@gmai.com`;
  const meant = `e2e-signin-d-${stamp}@gmail.com`;

  // One slip in the mail provider's name: the page asks, and no account is made.
  await page.goto("/signup");
  await page.getByLabel("Email").fill(typed);
  await page.getByLabel("Password", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText(`Did you mean ${meant}?`)).toBeVisible();
  await shot(page, "02-create-account-did-you-mean");
  await expect(page.getByText("No account has been made yet.")).toBeVisible();
  await page.getByRole("button", { name: `Yes, use ${meant}` }).click();
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
  await expect(page).toHaveURL(/\/onboarding/);

  // The account is on the corrected address, with the password typed before the question.
  await page.goto("/login");
  await expect(page.getByText(`You are signed in as ${meant}`)).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText("You are signed in as")).toHaveCount(0);
  await signIn(page, meant);
  await expect(page).toHaveURL(/\/onboarding/);
  expect(problems.filter((p) => !p.includes("favicon"))).toEqual([]);
});

test("forgot password: the emailed link, opened in another browser, sets a new password", async ({ page, browser }) => {
  const problems = watch(page);
  const who = `e2e-signin-e-${stamp}@test.local`;
  const fresh = "a new password 2";
  await createAccount(page, who);
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByText("You are signed in as")).toHaveCount(0);

  // A wrong password and an address with no account get the same words.
  await signIn(page, who, "not the password");
  await expect(refusal(page)).toContainText("That email and password do not match.");
  await expect(page.getByLabel("Email")).toHaveValue(who);
  await signIn(page, `e2e-signin-nobody-${stamp}@test.local`);
  await expect(refusal(page)).toContainText("That email and password do not match.");

  // Ask for the email.
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page).toHaveURL(/\/login\/forgot/);
  await page.getByLabel("Email").fill(who);
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect(page.getByRole("status")).toContainText(`If ${who} has an account`);
  const link = await emailLink(who);

  // Another browser with none of the first one's cookies: the phone, the other Chrome profile, the private window.
  // Found on staging, 2026-11-21: a link asked for in one window and opened in another did not work (D235).
  const other = await browser.newContext();
  const elsewhere = await other.newPage();
  await elsewhere.goto(link);
  await expect(elsewhere.getByText("That did not work")).toHaveCount(0);
  await expect(elsewhere).toHaveURL(/\/auth\/new-password/);
  await expect(elsewhere.getByText(`For ${who}.`)).toBeVisible();
  await shot(elsewhere, "02-choose-new-password");
  await elsewhere.getByLabel("Password", { exact: true }).fill(fresh);
  await elsewhere.getByRole("button", { name: "Save password" }).click();
  await expect(elsewhere).toHaveURL(/\/onboarding/);
  await other.close();

  // Back in the first browser: the old password is refused and the new one signs in.
  await signIn(page, who);
  await expect(refusal(page)).toContainText("That email and password do not match.");
  await signIn(page, who, fresh);
  await expect(page).toHaveURL(/\/onboarding/);
  expect(problems.filter((p) => !p.includes("favicon"))).toEqual([]);
});

test("the page for a new password sends a visitor with no link to ask for one", async ({ page }) => {
  await page.goto("/auth/new-password");
  await expect(page).toHaveURL(/\/login\/forgot/);
  await expect(page.getByRole("heading", { name: "Set a new password" })).toBeVisible();
});
