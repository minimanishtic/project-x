import type { NextRequest } from "next/server";
import { json, withUser } from "@/lib/api";
import { setLinkedInPlan } from "@/lib/linkedin-note";

// D237: whether the user's LinkedIn account is free or Premium. It sets which invitations carry a note by default.
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as { plan?: unknown };
  return withUser(async (user, db) => json(await setLinkedInPlan(db, user.id, body.plan)));
}
