// Shared by the browser tests: making an account and signing in with a password (D239), and reading the one email
// sign-in still sends from the local test mailbox (Mailpit).
import { expect, type Page } from "@playwright/test";

/** Every test account uses this password. The accounts live only in the local stack. */
export const E2E_PASSWORD = "e2e password 1";

/** Makes a new account on the sign-up page. A new account lands on onboarding, signed in, with no email step. */
export async function createAccount(page: Page, email: string, password = E2E_PASSWORD) {
  await page.goto("/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  // On a busy machine the local sign-in service can take longer than the form's 15 second limit, and the form then
  // says so (2026-11-23). The account may or may not exist by then: sign in, and if that is refused make it again.
  const slow = page.getByRole("main").getByRole("alert").filter({ hasText: "taking too long" });
  for (let attempt = 0; attempt < 3; attempt++) {
    const landed = await Promise.race([
      page.waitForURL(/\/onboarding/, { timeout: 60_000 }).then(() => true),
      slow.waitFor({ timeout: 60_000 }).then(() => false),
    ]);
    if (landed) return;
    await signIn(page, email, password);
    const refused = page.getByRole("main").getByRole("alert").filter({ hasText: "do not match" });
    const inNow = await Promise.race([
      page.waitForURL(/\/onboarding/, { timeout: 60_000 }).then(() => true),
      refused.waitFor({ timeout: 60_000 }).then(() => false),
      slow.waitFor({ timeout: 60_000 }).then(() => false),
    ]);
    if (inNow) return;
    await page.goto("/signup");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Create account" }).click();
  }
  await expect(page).toHaveURL(/\/onboarding/);
}

/** Fills the sign-in form and presses the button. The caller checks where it ends up. */
export async function signIn(page: Page, email: string, password = E2E_PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

/**
 * The link in the newest email to an address. Two link shapes are accepted: the one that goes to our own
 * /auth/callback with a token (D235), and Supabase's own /auth/v1/verify link.
 */
export async function emailLink(to: string): Promise<string> {
  for (let i = 0; i < 60; i++) {
    const list = (await (await fetch(`${process.env.MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`)).json()) as { messages?: { ID: string }[] };
    const id = list.messages?.[0]?.ID;
    if (id) {
      const msg = (await (await fetch(`${process.env.MAILPIT_URL}/api/v1/message/${id}`)).json()) as { Text?: string; HTML?: string };
      const link = `${msg.Text}\n${msg.HTML}`.match(/https?:\/\/[^\s"'<>]+(?:\/auth\/callback\?|\/auth\/v1\/verify)[^\s"'<>]+/)?.[0];
      if (link) return link.replace(/&amp;/g, "&");
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("no email with a link");
}

/**
 * Saves a picture of the whole page at desktop and at phone width when SCREENS names a folder; otherwise does nothing.
 * For looking at every screen after a design change: `SCREENS=/some/folder pnpm e2e`.
 * The text cursor is left alone: hiding it writes a style onto every field, and on a page that is still loading React
 * then reports that the field does not match what the server sent.
 */
export async function shot(page: Page, name: string) {
  const dir = process.env.SCREENS;
  if (!dir) return;
  const size = page.viewportSize();
  await page.screenshot({ path: `${dir}/${name}-desktop.png`, fullPage: true, caret: "initial" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: `${dir}/${name}-phone.png`, fullPage: true, caret: "initial" });
  if (size) await page.setViewportSize(size);
}
