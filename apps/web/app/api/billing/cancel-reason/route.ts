// Cancel flow (BUILD_PLAN 2.8): the reason is captured to events before the Stripe portal handles cancellation.
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { withUser } from "@/lib/api";
import { soft } from "@app/integrations/db";

export const CANCEL_REASONS = ["found_a_job", "too_expensive", "not_enough_replies", "quality", "pausing_search", "other"] as const;
const Body = z.object({ reason: z.enum(CANCEL_REASONS), note: z.string().max(1000).optional() });

export async function POST(request: NextRequest) {
  return withUser(async (user, db) => {
    const parsed = Body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Pick a reason." }, { status: 400 });
    soft(await db.from("events").insert({ user_id: user.id, name: "billing.cancel_reason", props_json: parsed.data }), "events insert");
    return NextResponse.json({ ok: true });
  });
}
