// Google redirects here after consent. Checks state and the signed-in user, then stores the mailbox.
import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@app/core/env";
import { adminDb } from "@/lib/admin-db";
import { getUser } from "@/lib/auth";
import { connectMailbox } from "@/lib/gmail";
import { GMAIL_COOKIE, gmailAdapter } from "@/lib/gmail-server";

export async function GET(request: NextRequest) {
  const env = serverEnv();
  const back = (q: string) => {
    const res = NextResponse.redirect(`${env.NEXT_PUBLIC_APP_URL}/app/settings?gmail=${q}`);
    res.cookies.delete({ name: GMAIL_COOKIE, path: "/api/gmail" });
    return res;
  };
  const user = await getUser();
  if (!user) return NextResponse.redirect(`${env.NEXT_PUBLIC_APP_URL}/login`);
  const saved = readCookie(request.cookies.get(GMAIL_COOKIE)?.value);
  const p = request.nextUrl.searchParams;
  if (p.get("error")) return back("cancelled");
  const code = p.get("code");
  if (!code || !saved.state || !saved.verifier || p.get("state") !== saved.state || saved.uid !== user.id) return back("failed");
  const r = await connectMailbox(adminDb(), gmailAdapter(), user.id, code, saved.verifier);
  return back(r.ok ? "connected" : r.reason);
}

function readCookie(v: string | undefined): { state?: string; verifier?: string; uid?: string } {
  try {
    return JSON.parse(v ?? "{}") as { state?: string; verifier?: string; uid?: string };
  } catch {
    return {};
  }
}
