import type { NextRequest } from "next/server";
import { json, withUser } from "@/lib/api";
import { markReply } from "@/lib/outreach";

export async function POST(request: NextRequest, { params }: { params: Promise<{ messageId: string }> }) {
  const { messageId } = await params;
  const body = (await request.json().catch(() => ({}))) as { type?: string };
  return withUser(async (user, db) => json(await markReply(db, user.id, messageId, String(body.type ?? ""))));
}
