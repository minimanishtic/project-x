// POST /api/campaigns (SPEC 8): start a cycle. Requires a parsed CV, preferences and an active subscription (D18).
import { NextResponse } from "next/server";
import { serverEnv } from "@app/core/env";
import { createServiceClient } from "@app/integrations/db";
import { triggerCampaignRun } from "@app/integrations/trigger";
import { getUser } from "@/lib/auth";
import { hasActiveSubscription } from "@/lib/billing";

export async function POST() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const env = serverEnv();
  const db = createServiceClient(env);
  const { data: profile } = await db.from("profiles").select("cv_json, preferences_json").eq("user_id", user.id).single();
  if (!profile?.cv_json) return NextResponse.json({ error: "Upload your CV first." }, { status: 409 });
  const { data: open } = await db.from("campaigns").select("id").eq("user_id", user.id).neq("state", "closed").maybeSingle();
  if (open) return NextResponse.json({ error: "You already have an active cycle.", campaignId: open.id }, { status: 409 });
  // Gate 1 runs inside the workflow; payment is checked after Gate 1. Starting is allowed only when paid (SPEC 8).
  if (!(await hasActiveSubscription(db, user.id))) return NextResponse.json({ error: "Start your subscription first." }, { status: 402 });
  const { data: c, error } = await db.from("campaigns").insert({ user_id: user.id, state: "draft", budget_usd: env.CAMPAIGN_BUDGET_USD }).select("id").single();
  if (error || !c) return NextResponse.json({ error: "Could not create the cycle." }, { status: 500 });
  const runId = await triggerCampaignRun(env.TRIGGER_SECRET_KEY, c.id, user.id);
  await db.from("campaigns").update({ run_id: runId }).eq("id", c.id);
  return NextResponse.json({ campaignId: c.id, runId }, { status: 201 });
}
