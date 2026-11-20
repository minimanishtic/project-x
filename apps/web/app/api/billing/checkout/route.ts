// Checkout (BUILD_PLAN S.3, D122): a Razorpay subscription on the $99/month plan; the user authorises it on Razorpay.
import { NextResponse } from "next/server";
import { serverEnv } from "@app/core/env";
import { createServiceClient } from "@app/integrations/db";
import { getUser } from "@/lib/auth";
import { startRazorpayCheckout } from "@/lib/billing";
import { razorpayAdapter } from "@/lib/razorpay-server";
import { reportError } from "@/lib/report";

export async function POST() {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  try {
    const r = await startRazorpayCheckout({ db: createServiceClient(serverEnv()), provider: razorpayAdapter() }, user.id);
    if ("url" in r) return NextResponse.json({ url: r.url });
    // The user has paid and Razorpay knows it; the page refreshes and shows the subscription as confirming or active (audit W1).
    if ("confirming" in r) return NextResponse.json({ confirming: true, active: r.active });
    return NextResponse.json({ error: r.error }, { status: r.status });
  } catch (e) {
    reportError("billing.checkout", e);
    return NextResponse.json({ error: "Payments are not available right now. Try again later." }, { status: 503 });
  }
}
