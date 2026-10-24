// Starts the Gmail consent flow (gmail.send only, plus openid email to learn the address).
import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { serverEnv } from "@app/core/env";
import { pkcePair } from "@app/integrations/gmail";
import { getUser } from "@/lib/auth";
import { GMAIL_COOKIE, gmailAdapter } from "@/lib/gmail-server";

export async function GET() {
  const env = serverEnv();
  const user = await getUser();
  if (!user) return NextResponse.redirect(`${env.NEXT_PUBLIC_APP_URL}/login`);
  if (!env.GMAIL_SEND_ENABLED) return NextResponse.redirect(`${env.NEXT_PUBLIC_APP_URL}/app/settings?gmail=unavailable`); // D167
  const gmail = gmailAdapter();
  // NEEDS-KEY: GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET
  if (!gmail.configured()) return NextResponse.redirect(`${env.NEXT_PUBLIC_APP_URL}/app/settings?gmail=unavailable`);
  const state = randomBytes(16).toString("base64url");
  const { verifier, challenge } = pkcePair();
  const res = NextResponse.redirect(gmail.authUrl(state, challenge, user.email ?? undefined));
  res.cookies.set(GMAIL_COOKIE, JSON.stringify({ state, verifier, uid: user.id }), { httpOnly: true, secure: env.APP_ENV !== "local", sameSite: "lax", path: "/api/gmail", maxAge: 600 });
  return res;
}
