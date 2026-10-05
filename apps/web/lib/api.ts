import "server-only";
import { NextResponse } from "next/server";
import { adminDb } from "./admin-db";
import { getUser, type SessionUser } from "./auth";

/** Session check + service DB for route handlers. Returns a 401 response when signed out. */
export async function withUser<T>(fn: (user: SessionUser, db: ReturnType<typeof adminDb>) => Promise<T>): Promise<T | NextResponse> {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  return fn(user, adminDb());
}

export function json(r: { status: number; body: unknown }) {
  return NextResponse.json(r.body, { status: r.status });
}
