// Magic-link sign-up against the local GoTrue + Mailpit (BUILD_PLAN 0.6). No external email is sent.
import { createClient } from "@supabase/supabase-js";
import { afterAll, describe, expect, it } from "vitest";
import { connect, localKeys } from "./helpers";

const keys = localKeys();
const email = `magic-${Date.now()}@test.local`;

async function waitForMail(to: string): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const res = await fetch(`${keys.mailpitUrl}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`);
    const list = (await res.json()) as { messages?: { ID: string }[] };
    const id = list.messages?.[0]?.ID;
    if (id) {
      const msg = (await (await fetch(`${keys.mailpitUrl}/api/v1/message/${id}`)).json()) as { HTML?: string; Text?: string };
      return `${msg.Text ?? ""}\n${msg.HTML ?? ""}`;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`no email for ${to}`);
}

afterAll(async () => {
  const db = await connect();
  await db.query(`delete from auth.users where email = $1`, [email]);
  await db.end();
});

describe("magic link sign-up", () => {
  // D235: the email links to our own /auth/callback with a token hash, and the hash is verified on the server. The link
  // is not tied to the browser that asked for it (the default link was: staging, 2026-11-21).
  it("emails a link to our callback whose token signs in from any client, and creates the profile", async () => {
    const memory = () => {
      const storage = new Map<string, string>();
      return { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) };
    };
    // The app asks with a PKCE client (@supabase/ssr's default), so the test does too.
    const asker = createClient(keys.apiUrl, keys.publishableKey, { auth: { flowType: "pkce", persistSession: true, storage: memory() } });
    const { error } = await asker.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true, emailRedirectTo: "http://localhost:3000/auth/callback?next=/app" },
    });
    expect(error).toBeNull();

    const body = await waitForMail(email);
    expect(body).not.toContain("/auth/v1/verify");
    const link = body.match(/https?:\/\/[^\s"'<>]+\/auth\/callback\?[^\s"'<>]+/)?.[0]?.replace(/&amp;/g, "&");
    expect(link).toBeTruthy();
    const url = new URL(link!);
    expect(`${url.origin}${url.pathname}`).toBe("http://localhost:3000/auth/callback");
    expect(url.searchParams.get("next")).toBe("/app");
    expect(url.searchParams.get("type")).toBe("email");
    const tokenHash = url.searchParams.get("token_hash");
    expect(tokenHash).toBeTruthy();

    // A second client that never asked for the link: another browser, a phone. This is what /auth/callback does.
    const client = createClient(keys.apiUrl, keys.publishableKey, { auth: { flowType: "pkce", persistSession: true, storage: memory() } });
    const { data, error: otpErr } = await client.auth.verifyOtp({ token_hash: tokenHash!, type: "email" });
    expect(otpErr).toBeNull();
    expect(data.session?.user.email).toBe(email);

    // One use only.
    const again = await client.auth.verifyOtp({ token_hash: tokenHash!, type: "email" });
    expect(again.error).not.toBeNull();

    const db = await connect();
    const r = await db.query(`select role, concierge from profiles where user_id = $1`, [data.session!.user.id]);
    await db.end();
    expect(r.rows).toEqual([{ role: "user", concierge: false }]); // D144: no concierge review by default

    // The session reads its own profile through RLS.
    const own = await client.from("profiles").select("user_id");
    expect(own.data).toHaveLength(1);
  });
});
