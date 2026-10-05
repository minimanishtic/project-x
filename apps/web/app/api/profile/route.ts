// POST /api/profile: function and Gate 1 preferences. The owner may only change these columns (RLS column grants).
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { Preferences } from "@app/schemas";
import { createClient } from "@/lib/supabase/server";
import { getUser } from "@/lib/auth";

// Only the Product engine is offered at launch; BD and the rest are waitlisted (D1).
const Body = z.object({ function: z.literal("product"), preferences: Preferences });

export async function POST(request: NextRequest) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Check the highlighted fields.", issues: parsed.error.issues.map((i) => i.path.join(".")) }, { status: 400 });
  // Written with the user's own session: RLS and column grants are the guard here.
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ function: parsed.data.function, preferences_json: parsed.data.preferences as never, target_markets: parsed.data.preferences.target_markets })
    .eq("user_id", user.id);
  if (error) return NextResponse.json({ error: "Could not save. Try again." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
