// DELETE /api/account (SPEC 8): Session + re-auth. Stops all work now; data is deleted within 7 days (daily job).
import { NextResponse } from "next/server";
import { adminDb } from "@/lib/admin-db";
import { isRecentAuth, requestDeletion } from "@/lib/account";
import { createClient } from "@/lib/supabase/server";

export async function DELETE() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!isRecentAuth(claims.iat as number | undefined)) return NextResponse.json({ error: "For your security, sign in again to delete your account." }, { status: 401 });
  await requestDeletion(adminDb(), claims.sub);
  await supabase.auth.signOut();
  return NextResponse.json({ ok: true, message: "Your account is scheduled for deletion. It completes within 7 days." });
}
