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
  it("emails a link whose PKCE code yields a session, and creates the profile", async () => {
    const storage = new Map<string, string>();
    const client = createClient(keys.apiUrl, keys.publishableKey, {
      auth: {
        flowType: "pkce",
        persistSession: true,
        storage: {
          getItem: (k) => storage.get(k) ?? null,
          setItem: (k, v) => void storage.set(k, v),
          removeItem: (k) => void storage.delete(k),
        },
      },
    });
    const { error } = await client.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: true, emailRedirectTo: "http://localhost:3000/auth/callback?next=/app" },
    });
    expect(error).toBeNull();

    const body = await waitForMail(email);
    const link = body.match(/https?:\/\/[^\s"'<>]+\/auth\/v1\/verify[^\s"'<>]+/)?.[0]?.replace(/&amp;/g, "&");
    expect(link).toBeTruthy();

    const verify = await fetch(link!, { redirect: "manual" });
    const location = verify.headers.get("location") ?? "";
    expect(location).toContain("/auth/callback");
    const code = new URL(location).searchParams.get("code");
    expect(code).toBeTruthy();

    const { data, error: exErr } = await client.auth.exchangeCodeForSession(code!);
    expect(exErr).toBeNull();
    expect(data.session?.user.email).toBe(email);

    const db = await connect();
    const r = await db.query(`select role, concierge from profiles where user_id = $1`, [data.session!.user.id]);
    await db.end();
    expect(r.rows).toEqual([{ role: "user", concierge: false }]); // D144: no concierge review by default

    // The session reads its own profile through RLS.
    const own = await client.from("profiles").select("user_id");
    expect(own.data).toHaveLength(1);
  });
});
