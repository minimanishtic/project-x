// Cancel at the end of the paid period (D6 cancel anytime; Razorpay has no customer portal). Access stays until then.
import { NextResponse } from "next/server";
import { withUser } from "@/lib/api";
import { cancelRazorpayAtPeriodEnd } from "@/lib/billing";
import { razorpayAdapter } from "@/lib/razorpay-server";
import { reportError } from "@/lib/report";

export async function POST() {
  return withUser(async (user, db) => {
    try {
      const r = await cancelRazorpayAtPeriodEnd({ db, provider: razorpayAdapter() }, user.id);
      return "ok" in r ? NextResponse.json({ ok: true }) : NextResponse.json({ error: r.error }, { status: r.status });
    } catch (e) {
      reportError("billing.cancel", e);
      return NextResponse.json({ error: "Could not cancel right now. Try again later." }, { status: 503 });
    }
  });
}
