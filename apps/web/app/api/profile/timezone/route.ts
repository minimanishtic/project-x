// POST /api/profile/timezone: the browser's IANA time zone, the fallback send window when a company's HQ is unknown.
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isValidTimezone } from "@app/core";
import { getUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const Body = z.object({ timezone: z.string().min(1).max(64).refine(isValidTimezone) });

export async function POST(request: NextRequest) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Unknown time zone." }, { status: 400 });
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ timezone: parsed.data.timezone }).eq("user_id", user.id);
  if (error) return NextResponse.json({ error: "Could not save. Try again." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
