import type { NextRequest } from "next/server";
import { json, withUser } from "@/lib/api";
import { setNoteChoice } from "@/lib/linkedin-note";

// D237: the user's tick for one LinkedIn invitation, with its note or without.
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as { include?: unknown };
  return withUser(async (user, db) => json(await setNoteChoice(db, user.id, id, body.include)));
}
