import { NextResponse } from "next/server";
import { withUser } from "@/lib/api";
import { disconnectMailbox } from "@/lib/gmail";
import { gmailAdapter } from "@/lib/gmail-server";

export async function POST() {
  return withUser(async (user, db) => {
    await disconnectMailbox(db, gmailAdapter(), user.id);
    return NextResponse.json({ ok: true });
  });
}
