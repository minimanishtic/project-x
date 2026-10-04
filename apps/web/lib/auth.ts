// Server-side auth helpers. Admin checks always run on the server against the database (SPEC 8).
import "server-only";
import { notFound, redirect } from "next/navigation";
import { serverEnv } from "@app/core/env";
import { createServiceClient } from "@app/integrations/db";
import { createClient } from "./supabase/server";

export interface SessionUser {
  id: string;
  email: string | null;
}

export async function getUser(): Promise<SessionUser | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  return { id: claims.sub, email: (claims.email as string | undefined) ?? null };
}

export async function requireUser(next = "/app"): Promise<SessionUser> {
  const user = await getUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

export async function isAdmin(userId: string): Promise<boolean> {
  const db = createServiceClient(serverEnv());
  const { data, error } = await db.from("profiles").select("role").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(`profile lookup failed: ${error.message}`);
  return data?.role === "admin";
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser("/admin");
  // notFound rather than 403: does not reveal that an admin area exists (forbidden() is experimental in Next 16).
  if (!(await isAdmin(user.id))) notFound();
  return user;
}
