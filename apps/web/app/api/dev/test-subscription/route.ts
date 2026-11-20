// LOCAL ONLY: stands in for Razorpay test checkout until RAZORPAY_* keys exist (NEEDS-KEY: RAZORPAY_KEY_ID).
// Refused when APP_ENV is not "local" or when a Razorpay key is configured.
import { NextResponse } from "next/server";
import { serverEnv } from "@app/core/env";
import { withUser } from "@/lib/api";
import { runner } from "@/lib/runner";
import { must, soft } from "@app/integrations/db";

export async function POST() {
  const env = serverEnv();
  if (env.APP_ENV !== "local" || env.RAZORPAY_KEY_ID) return NextResponse.json({ error: "Not available." }, { status: 404 });
  return withUser(async (user, db) => {
    must(await db.from("subscriptions").upsert(
      { user_id: user.id, provider: "manual", provider_status: "local_test", status: "active", price_id: "local_test_price", current_period_end: new Date(Date.now() + 30 * 86_400_000).toISOString() },
      { onConflict: "user_id" },
    ), "subscriptions upsert");
    soft(await db.from("events").insert({ user_id: user.id, name: "billing.local_test_subscription", props_json: {} }), "events insert");
    // Resume a campaign waiting for payment, like the Razorpay webhook does.
    const data = must(await db.from("campaigns").select("payment_token_id").eq("user_id", user.id).eq("paused_reason", "no_subscription").not("payment_token_id", "is", null), "campaigns read");
    for (const c of data ?? []) await runner.completeToken()(c.payment_token_id!, { paid: true, local: true });
    return NextResponse.json({ ok: true });
  });
}
