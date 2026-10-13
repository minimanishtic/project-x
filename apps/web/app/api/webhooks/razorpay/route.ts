// Razorpay webhooks (BUILD_PLAN S.3, D122): signature first (raw body), dedupe on razorpay:{event_id}, re-fetch the
// subscription, store, 200. A 5xx makes Razorpay retry. Excluded from the auth proxy matcher.
// Docs: https://razorpay.com/docs/webhooks/validate-test/
import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@app/core/env";
import { createServiceClient } from "@app/integrations/db";
import { handleRazorpayEvent } from "@/lib/billing";
import { razorpayAdapter } from "@/lib/razorpay-server";
import { runner } from "@/lib/runner";

export async function POST(request: NextRequest) {
  const provider = razorpayAdapter();
  const raw = await request.text(); // raw body: the signature is computed over the exact bytes
  let event;
  try {
    event = provider.verifyWebhook(raw, request.headers);
  } catch {
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }
  const env = serverEnv();
  if (env.APP_ENV === "local" && env.RAZORPAY_CAPTURE_WEBHOOKS) await captureLocally(event.id, event.type, raw);
  try {
    const outcome = await handleRazorpayEvent({ db: createServiceClient(env), provider, completeToken: runner.completeToken() }, event);
    return NextResponse.json({ received: true, outcome });
  } catch {
    return NextResponse.json({ error: "Processing failed; Razorpay will retry." }, { status: 500 });
  }
}

/** Local only (RAZORPAY_CAPTURE_WEBHOOKS): the verified raw body, to turn into a fixture. Holds personal data: gitignored. */
async function captureLocally(eventId: string, type: string, raw: string): Promise<void> {
  const { mkdir, writeFile } = await import("node:fs/promises");
  const { join, resolve } = await import("node:path");
  const dir = resolve(process.cwd(), "../../fixtures/razorpay/.captured");
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}-${type}-${eventId}.json`), raw);
}
