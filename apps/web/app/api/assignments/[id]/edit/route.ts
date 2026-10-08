import type { NextRequest } from "next/server";
import { json, withUser } from "@/lib/api";
import { editAssignment, type Slots } from "@/lib/edits";
import { runner } from "@/lib/runner";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as { slots?: Slots; note?: string; headings?: Slots };
  return withUser(async (user, db) => {
    const r = await editAssignment(db, user.id, id, body.slots ?? ({} as Slots), typeof body.note === "string" ? body.note : undefined, body.headings);
    if (r.status === 200 && r.body.id) await runner.renderAssignment(r.body.id);
    return json(r);
  });
}
