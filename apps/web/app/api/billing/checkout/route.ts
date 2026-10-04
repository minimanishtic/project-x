import { NextResponse } from "next/server";
import { serverEnv } from "@app/core/env";
import { createServiceClient } from "@app/integrations/db";
import { getUser } from "@/lib/auth";
import { stripeAdapter } from "@/lib/stripe-server";

export async function POST() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const env = serverEnv();
  const { data: sub } = await createServiceClient(env)
    .from("subscriptions")
    .select("stripe_customer_id")
    .eq("user_id", user.id)
    .maybeSingle();
  const { url } = await stripeAdapter().createCheckoutSession({
    userId: user.id,
    email: user.email,
    customerId: sub?.stripe_customer_id ?? null,
    successUrl: `${env.NEXT_PUBLIC_APP_URL}/app?checkout=success`,
    cancelUrl: `${env.NEXT_PUBLIC_APP_URL}/pricing?checkout=cancelled`,
  });
  return NextResponse.json({ url });
}
