// GET /api/export (SPEC 8): Session + re-auth (signed in within 15 minutes).
import { NextResponse } from "next/server";
import { adminDb } from "@/lib/admin-db";
import { exportData, isRecentAuth } from "@/lib/account";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const { data } = await (await createClient()).auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!isRecentAuth(claims.iat as number | undefined)) return NextResponse.json({ error: "For your security, sign in again to export." }, { status: 401 });
  const body = await exportData(adminDb(), claims.sub);
  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: { "content-type": "application/json", "content-disposition": `attachment; filename="project-x-export-${new Date().toISOString().slice(0, 10)}.json"` },
  });
}
