// POST /api/profile: function and Gate 1 preferences. The owner may only change these columns (RLS column grants).
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUser } from "@/lib/auth";
import { checkProfileUpdate } from "@/lib/profile";

export async function POST(request: NextRequest) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const checked = checkProfileUpdate(await request.json().catch(() => null));
  if (!checked.ok) return NextResponse.json(checked.body, { status: checked.status });
  const { data } = checked;
  // Written with the user's own session: RLS and column grants are the guard here.
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ function: data.function, preferences_json: data.preferences as never, target_markets: data.preferences.target_markets })
    .eq("user_id", user.id);
  if (error) return NextResponse.json({ error: "Could not save. Try again." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
