// Shared Sentry options for web and workers (BUILD_PLAN 0.9). No SDK import here: the SDKs pass this object to init().
// Privacy: default Sentry v11 data collection is turned off for bodies, headers, cookies, query params, user info,
// DB data and AI inputs/outputs; every event also goes through our redaction (D30) before leaving the process.
// Docs (accessed 2026-10-04): https://docs.sentry.io/platforms/javascript/guides/nextjs/manual-setup/
import { redactEvent } from "./redaction";

export function sentryOptions(env: { dsn: string | undefined; appEnv: string }) {
  return {
    dsn: env.dsn,
    enabled: Boolean(env.dsn), // NEEDS-KEY: SENTRY_DSN / NEXT_PUBLIC_SENTRY_DSN
    environment: env.appEnv,
    tracesSampleRate: env.appEnv === "production" ? 0.1 : 1.0,
    sendDefaultPii: false,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      genAI: { inputs: false, outputs: false },
    },
    beforeSend: <E>(event: E) => redactEvent(event),
    beforeSendTransaction: <E>(event: E) => redactEvent(event),
  };
}
