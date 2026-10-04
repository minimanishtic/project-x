// Stripe webhooks: signature first, dedupe, sync, 200 fast (SPEC 8). Excluded from the auth proxy matcher.
import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@app/core/env";
import { createServiceClient } from "@app/integrations/db";
import { triggerCompleteToken } from "@app/integrations/trigger";
import { handleStripeEvent } from "@/lib/billing";
import { stripeAdapter } from "@/lib/stripe-server";

export async function POST(request: NextRequest) {
  const stripe = stripeAdapter();
  const raw = await request.text(); // raw body is required for signature verification
  let event;
  try {
    event = stripe.verifyWebhook(raw, request.headers.get("stripe-signature"));
  } catch {
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }
  try {
    const outcome = await handleStripeEvent(
      {
        db: createServiceClient(serverEnv()),
        retrieveSubscription: (id) => stripe.retrieveSubscription(id),
        completeToken: serverEnv().TRIGGER_SECRET_KEY ? triggerCompleteToken(serverEnv().TRIGGER_SECRET_KEY) : undefined,
      },
      event,
    );
    return NextResponse.json({ received: true, outcome });
  } catch {
    return NextResponse.json({ error: "Processing failed; Stripe will retry." }, { status: 500 });
  }
}
