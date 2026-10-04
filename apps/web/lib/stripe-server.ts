import "server-only";
import { serverEnv } from "@app/core/env";
import { StripeAdapter } from "@app/integrations/stripe";

export function stripeAdapter(): StripeAdapter {
  const env = serverEnv();
  return new StripeAdapter({
    secretKey: env.STRIPE_SECRET_KEY,
    webhookSecret: env.STRIPE_WEBHOOK_SECRET,
    priceId: env.STRIPE_PRICE_ID_MONTHLY,
    appEnv: env.APP_ENV,
  });
}
