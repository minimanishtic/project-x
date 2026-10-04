import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@app/core";

Sentry.init(sentryOptions({ dsn: process.env.SENTRY_DSN, appEnv: process.env.APP_ENV ?? "local" }));
