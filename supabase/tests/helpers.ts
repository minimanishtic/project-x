import { randomUUID } from "node:crypto";
import pg from "pg";

export const DB_URL = process.env.SUPABASE_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

export async function connect(): Promise<pg.Client> {
  const c = new pg.Client({ connectionString: DB_URL });
  await c.connect();
  return c;
}

/** Inserts an auth user as superuser; the on_auth_user_created trigger creates the profile. */
export async function createUser(db: pg.Client, label: string): Promise<string> {
  const id = randomUUID();
  await db.query(
    // Token columns must be '' (not NULL) or Supabase Auth cannot load the user (e.g. admin.deleteUser).
    `insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
       confirmation_token, recovery_token, email_change_token_new, email_change_token_current, email_change, phone_change, phone_change_token, reauthentication_token)
     values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, '', now(), now(), now(), '{}', '{}', '', '', '', '', '', '', '', '')`,
    [id, `${label}-${id.slice(0, 8)}@test.local`],
  );
  return id;
}

/** Runs fn as an authenticated user (or anon when userId is null) inside a rolled-back transaction. */
export async function asRole<T>(db: pg.Client, userId: string | null, fn: () => Promise<T>): Promise<T> {
  await db.query("begin");
  try {
    if (userId) {
      await db.query("set local role authenticated");
      await db.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: userId, role: "authenticated" }),
      ]);
    } else {
      await db.query("set local role anon");
      await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ role: "anon" })]);
    }
    return await fn();
  } finally {
    await db.query("rollback");
  }
}

/** Count of visible rows, or "denied" when the role has no privilege on the table. */
export async function visibleCount(db: pg.Client, sql: string, params: unknown[] = []): Promise<number | "denied"> {
  await db.query("savepoint s");
  try {
    const r = await db.query(sql, params);
    await db.query("release savepoint s");
    return r.rowCount ?? 0;
  } catch (e) {
    await db.query("rollback to savepoint s");
    if ((e as { code?: string }).code === "42501") return "denied";
    throw e;
  }
}

import { execFileSync } from "node:child_process";

export interface LocalKeys {
  apiUrl: string;
  publishableKey: string;
  secretKey: string;
  mailpitUrl: string;
}

/** Keys of the LOCAL Supabase stack, read from `supabase status` (never from .env files). */
export function localKeys(): LocalKeys {
  const out = execFileSync("pnpm", ["exec", "supabase", "status", "-o", "json"], { encoding: "utf8" });
  const j = JSON.parse(out.slice(out.indexOf("{"))) as Record<string, string>;
  return {
    apiUrl: j.API_URL!,
    publishableKey: j.PUBLISHABLE_KEY!,
    secretKey: j.SECRET_KEY!,
    mailpitUrl: j.MAILPIT_URL ?? "http://127.0.0.1:54324",
  };
}
