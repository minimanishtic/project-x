import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@app/core/sentry";

Sentry.init(sentryOptions({ dsn: process.env.NEXT_PUBLIC_SENTRY_DSN, appEnv: process.env.NEXT_PUBLIC_APP_ENV ?? "local" }));

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
