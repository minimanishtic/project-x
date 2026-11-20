// POST /api/campaigns (SPEC 8): start a cycle. Requires a parsed CV, preferences and an active subscription (D18).
// The rules and the recovery from a failed start are in lib/campaign-start.ts (audit W2).
import { NextResponse } from "next/server";
import { serverEnv } from "@app/core/env";
import { createServiceClient } from "@app/integrations/db";
import { getUser } from "@/lib/auth";
import { startCycle } from "@/lib/campaign-start";
import { reportError } from "@/lib/report";
import { runner } from "@/lib/runner";

export async function POST() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const env = serverEnv();
  const r = await startCycle(createServiceClient(env), user.id, { start: (campaignId, userId) => runner.startCampaign(campaignId, userId), budgetUsd: env.CAMPAIGN_BUDGET_USD, log: (e) => reportError("campaigns.start", e) });
  return NextResponse.json(r.body, { status: r.status });
}
