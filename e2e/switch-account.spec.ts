// Found on staging, 2026-11-21: signed in as one account, Manish signed out on the sign-in page and asked for a link
// to another address, and saw the top-level error page ("Something went wrong"). This walks the same steps.
import { expect, test } from "@playwright/test";

const stamp = Date.now();
const first = `e2e-switch-a-${stamp}@test.local`;
const second = `e2e-switch-b-${stamp}@test.local`;

async function magicLink(to: string): Promise<string> {
  for (let i = 0; i < 60; i++) {
    const list = (await (await fetch(`${process.env.MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`)).json()) as { messages?: { ID: string }[] };
    const id = list.messages?.[0]?.ID;
    if (id) {
      const msg = (await (await fetch(`${process.env.MAILPIT_URL}/api/v1/message/${id}`)).json()) as { Text?: string; HTML?: string };
      const link = `${msg.Text}\n${msg.HTML}`.match(/https?:\/\/[^\s"'<>]+\/auth\/v1\/verify[^\s"'<>]+/)?.[0];
      if (link) return link.replace(/&amp;/g, "&");
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("no magic link email");
}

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
  await page.goto(await magicLink(first));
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
  await page.goto(await magicLink(second));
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
  await page.goto(await magicLink(mine));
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
