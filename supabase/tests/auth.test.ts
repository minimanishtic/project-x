// Sign-in against the local GoTrue + Mailpit: email and password, with no email at sign-up (D239), and the one email
// left, which sets a new password. No external email is sent.
import { createClient } from "@supabase/supabase-js";
import { afterAll, describe, expect, it } from "vitest";
import { connect, localKeys } from "./helpers";

const keys = localKeys();
const stamp = Date.now();
const email = `password-${stamp}@test.local`;
const FIRST = "first password 1";
const SECOND = "second password 2";

async function mailTo(to: string): Promise<string | null> {
  const res = await fetch(`${keys.mailpitUrl}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`);
  const list = (await res.json()) as { messages?: { ID: string }[] };
  const id = list.messages?.[0]?.ID;
  if (!id) return null;
  const msg = (await (await fetch(`${keys.mailpitUrl}/api/v1/message/${id}`)).json()) as { HTML?: string; Text?: string };
  return `${msg.Text ?? ""}\n${msg.HTML ?? ""}`;
}

async function waitForMail(to: string): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const body = await mailTo(to);
    if (body) return body;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`no email for ${to}`);
}

/** A client like the app's (PKCE, as @supabase/ssr sets it) with its own storage: one browser. */
function browser() {
  const storage = new Map<string, string>();
  const memory = { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) };
  return createClient(keys.apiUrl, keys.publishableKey, { auth: { flowType: "pkce", persistSession: true, storage: memory } });
}

afterAll(async () => {
  const db = await connect();
  await db.query(`delete from auth.users where email like $1`, [`password-${stamp}%@test.local`]);
  await db.end();
});

describe("email and password sign-in", () => {
  it("signs a new account in at once, with no email, and creates the profile", async () => {
    const client = browser();
    const { data, error } = await client.auth.signUp({ email, password: FIRST, options: { emailRedirectTo: "http://localhost:3000/auth/callback?next=/app" } });
    expect(error).toBeNull();
    expect(data.session?.user.email).toBe(email);

    const db = await connect();
    const r = await db.query(`select role, concierge from profiles where user_id = $1`, [data.session!.user.id]);
    await db.end();
    expect(r.rows).toEqual([{ role: "user", concierge: false }]); // D144: no concierge review by default

    // The session reads its own profile through RLS.
    const own = await client.from("profiles").select("user_id");
    expect(own.data).toHaveLength(1);

    // Nothing was emailed: there is no confirmation step.
    await new Promise((r) => setTimeout(r, 1000));
    expect(await mailTo(email)).toBeNull();
  });

  it("refuses a second account on the same address, a wrong password, and a password under 8 characters", async () => {
    const again = await browser().auth.signUp({ email, password: "another password" });
    expect(again.error?.code).toBe("user_already_exists");
    expect(again.data.session).toBeNull();

    const wrong = await browser().auth.signInWithPassword({ email, password: "not the password" });
    expect(wrong.error?.code).toBe("invalid_credentials");

    const short = await browser().auth.signUp({ email: `password-${stamp}-short@test.local`, password: "1234567" });
    expect(short.error?.code).toBe("weak_password");
  });

  it("signs in with the right password from another browser", async () => {
    const { data, error } = await browser().auth.signInWithPassword({ email, password: FIRST });
    expect(error).toBeNull();
    expect(data.session?.user.email).toBe(email);
  });

  // D235 for the one email that is left: it links to our own /auth/callback with a token hash, and the hash is verified
  // on the server, so the link is not tied to the browser that asked for it.
  it("emails a link to our callback that lets any browser choose a new password, once", async () => {
    const asker = browser();
    const { error } = await asker.auth.resetPasswordForEmail(email, { redirectTo: "http://localhost:3000/auth/callback?next=%2Fauth%2Fnew-password" });
    expect(error).toBeNull();

    const body = await waitForMail(email);
    expect(body).not.toContain("/auth/v1/verify");
    const link = body.match(/https?:\/\/[^\s"'<>]+\/auth\/callback\?[^\s"'<>]+/)?.[0]?.replace(/&amp;/g, "&");
    expect(link).toBeTruthy();
    const url = new URL(link!);
    expect(`${url.origin}${url.pathname}`).toBe("http://localhost:3000/auth/callback");
    expect(url.searchParams.get("next")).toBe("/auth/new-password");
    expect(url.searchParams.get("type")).toBe("recovery");
    const tokenHash = url.searchParams.get("token_hash");
    expect(tokenHash).toBeTruthy();

    // A second client that never asked for the link: another browser, a phone. This is what /auth/callback does.
    const elsewhere = browser();
    const { data, error: otpErr } = await elsewhere.auth.verifyOtp({ token_hash: tokenHash!, type: "recovery" });
    expect(otpErr).toBeNull();
    expect(data.session?.user.email).toBe(email);
    const saved = await elsewhere.auth.updateUser({ password: SECOND });
    expect(saved.error).toBeNull();

    // One use only.
    const reused = await browser().auth.verifyOtp({ token_hash: tokenHash!, type: "recovery" });
    expect(reused.error).not.toBeNull();

    // The new password works and the old one does not.
    expect((await browser().auth.signInWithPassword({ email, password: SECOND })).error).toBeNull();
    expect((await browser().auth.signInWithPassword({ email, password: FIRST })).error?.code).toBe("invalid_credentials");
  });

  it("answers a reset request for an unknown address the same way, and sends nothing", async () => {
    const unknown = `password-${stamp}-nobody@test.local`;
    const { error } = await browser().auth.resetPasswordForEmail(unknown, { redirectTo: "http://localhost:3000/auth/callback?next=%2Fauth%2Fnew-password" });
    expect(error).toBeNull();
    await new Promise((r) => setTimeout(r, 1000));
    expect(await mailTo(unknown)).toBeNull();
  });
});
