import type { NextRequest } from "next/server";
import { json, withUser } from "@/lib/api";
import { editMessage } from "@/lib/edits";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as { subject?: string; body?: string };
  return withUser(async (user, db) => json(await editMessage(db, user.id, id, { subject: String(body.subject ?? ""), body: String(body.body ?? "") })));
}
