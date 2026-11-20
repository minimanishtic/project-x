import { NextResponse } from "next/server";
import { serverEnv } from "@app/core/env";
import { createServiceClient } from "@app/integrations/db";
import { getUser } from "@/lib/auth";
import { stripeAdapter } from "@/lib/stripe-server";
import { must } from "@app/integrations/db";

export async function POST() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const env = serverEnv();
  const sub = must(await createServiceClient(env)
    .from("subscriptions")
    .select("stripe_customer_id")
    .eq("user_id", user.id)
    .maybeSingle(), "subscriptions read");
  if (!sub?.stripe_customer_id) return NextResponse.json({ error: "No billing account yet." }, { status: 404 });
  const { url } = await stripeAdapter().createPortalSession(sub.stripe_customer_id, `${env.NEXT_PUBLIC_APP_URL}/app/settings`);
  return NextResponse.json({ url });
}
