// POST /api/cv/parse: starts the parse-cv step for the uploaded file (worker; route handlers never call the LLM).
import { NextResponse } from "next/server";
import { withUser } from "@/lib/api";
import { hasActiveSubscription } from "@/lib/billing";
import { runner } from "@/lib/runner";

export async function POST() {
  return withUser(async (user, db) => {
    // Onboarding order is sign in, pay, CV (D139): no upload or parse spend before a subscription.
    if (!(await hasActiveSubscription(db, user.id))) return NextResponse.json({ error: "Start your subscription first." }, { status: 402 });
    const { data: p } = await db.from("profiles").select("cv_path, cv_status").eq("user_id", user.id).single();
    if (!p?.cv_path || p.cv_status !== "uploaded") return NextResponse.json({ error: "Upload your CV first." }, { status: 409 });
    await db.from("profiles").update({ cv_status: "parsing" }).eq("user_id", user.id);
    await runner.parseCv(user.id, p.cv_path);
    return NextResponse.json({ status: "parsing" }, { status: 202 });
  });
}
