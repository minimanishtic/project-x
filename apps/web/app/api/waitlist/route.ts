// Waitlist for functions not yet released (D1).
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { withUser } from "@/lib/api";

const Body = z.object({ function: z.enum(["bd", "sales", "marketing", "project_management", "hr"]) });

export async function POST(request: NextRequest) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Unknown function." }, { status: 400 });
  return withUser(async (user, db) => {
    await db.from("events").insert({ user_id: user.id, name: "waitlist.joined", props_json: { function: parsed.data.function } });
    return NextResponse.json({ ok: true });
  });
}
