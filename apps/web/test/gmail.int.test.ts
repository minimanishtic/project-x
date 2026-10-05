import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { GmailAdapter } from "@app/integrations/gmail";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../../supabase/tests/helpers";
import { connectMailbox, disconnectMailbox } from "../lib/gmail";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let a: string, b: string;
const sub = `sub-${Date.now()}`;

function fakeGmail(grant: { refreshToken: string; email: string; sub: string } | Error) {
  return {
    exchangeCode: vi.fn(async () => {
      if (grant instanceof Error) throw grant;
      return grant;
    }),
    revoke: vi.fn(async () => {}),
  } as unknown as GmailAdapter & { revoke: ReturnType<typeof vi.fn> };
}

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  a = await createUser(pgc, "gmail-a");
  b = await createUser(pgc, "gmail-b");
});
afterAll(async () => {
  await pgc.query(`delete from auth.users where id = any($1)`, [[a, b]]);
  await pgc.end();
});

describe("Gmail connect and disconnect (4.1)", () => {
  it("stores the mailbox and puts the refresh token in Vault", async () => {
    const r = await connectMailbox(db, fakeGmail({ refreshToken: "rt-a", email: "a@gmail.test", sub }), a, "code", "verifier");
    expect(r).toEqual({ ok: true, email: "a@gmail.test" });
    const mb = (await pgc.query(`select id, status, vault_secret_id, google_sub from mailboxes where user_id = $1`, [a])).rows[0];
    expect(mb).toMatchObject({ status: "connected", google_sub: sub });
    expect(mb.vault_secret_id).not.toBeNull();
    const { data } = await db.rpc("mailbox_token_get", { p_mailbox_id: mb.id });
    expect(data).toBe("rt-a");
  });

  it("reconnecting replaces the token in place and clears a revoked state", async () => {
    await pgc.query(`update mailboxes set status = 'revoked', revoked_at = now() where user_id = $1`, [a]);
    await connectMailbox(db, fakeGmail({ refreshToken: "rt-a2", email: "a@gmail.test", sub }), a, "c", "v");
    const rows = (await pgc.query(`select id, status, revoked_at from mailboxes where user_id = $1`, [a])).rows;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: "connected", revoked_at: null });
    expect((await db.rpc("mailbox_token_get", { p_mailbox_id: rows[0].id })).data).toBe("rt-a2");
  });

  it("refuses a Gmail account already connected to another user and revokes the new grant", async () => {
    const g = fakeGmail({ refreshToken: "rt-b", email: "a@gmail.test", sub });
    expect(await connectMailbox(db, g, b, "c", "v")).toMatchObject({ ok: false, reason: "taken" });
    expect(g.revoke).toHaveBeenCalledWith("rt-b");
    expect((await pgc.query(`select 1 from mailboxes where user_id = $1`, [b])).rowCount).toBe(0);
  });

  it("explains a grant without send permission", async () => {
    const r = await connectMailbox(db, fakeGmail(new Error("gmail: send permission was not granted")), b, "c", "v");
    expect(r).toMatchObject({ ok: false, reason: "failed" });
    expect((r as { message: string }).message).toMatch(/keep the send box ticked/);
  });

  it("disconnect revokes at Google and removes the mailbox and its secret", async () => {
    const id = (await pgc.query(`select id from mailboxes where user_id = $1`, [a])).rows[0].id;
    const g = fakeGmail({ refreshToken: "", email: "", sub: "" });
    await disconnectMailbox(db, g, a);
    expect(g.revoke).toHaveBeenCalledWith("rt-a2");
    expect((await pgc.query(`select 1 from mailboxes where user_id = $1`, [a])).rowCount).toBe(0);
    expect((await pgc.query(`select 1 from vault.secrets where name = $1`, [`gmail_refresh_${id}`])).rowCount).toBe(0);
  });
});
