// Razorpay webhooks (BUILD_PLAN S.3, D122, D129): verify the signature over the raw body, start the `razorpay-event`
// run (idempotency key razorpay:{event_id}), reply. Processing happens in the run, not here, so the reply stays inside
// Razorpay's 5-second timeout. A 5xx makes Razorpay resend. Excluded from the auth proxy matcher.
// Docs: https://razorpay.com/docs/webhooks/validate-test/, https://razorpay.com/docs/webhooks/faqs.md
import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@app/core/env";
import { acceptRazorpayWebhook } from "@/lib/billing";
import { razorpayAdapter } from "@/lib/razorpay-server";
import { reportError } from "@/lib/report";
import { runner } from "@/lib/runner";

export async function POST(request: NextRequest) {
  const raw = await request.text(); // raw body: the signature is computed over the exact bytes
  const provider = razorpayAdapter();
  const r = await acceptRazorpayWebhook(raw, request.headers, { verify: (b, h) => provider.verifyWebhook(b, h), start: (e) => runner.razorpayEvent(e), report: (e) => reportError("webhooks.razorpay", e) });
  const env = serverEnv();
  if (r.event && env.APP_ENV === "local" && env.RAZORPAY_CAPTURE_WEBHOOKS) await captureLocally(r.event.id, r.event.type, raw);
  return NextResponse.json(r.body, { status: r.status });
}

/** Local only (RAZORPAY_CAPTURE_WEBHOOKS): the verified raw body, to turn into a fixture. Holds personal data: gitignored. */
async function captureLocally(eventId: string, type: string, raw: string): Promise<void> {
  const { mkdir, writeFile } = await import("node:fs/promises");
  const { join, resolve } = await import("node:path");
  const dir = resolve(process.cwd(), "../../fixtures/razorpay/.captured");
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}-${type}-${eventId}.json`), raw);
}
