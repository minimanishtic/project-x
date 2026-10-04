// Sentry for Trigger.dev workers (BUILD_PLAN 0.9). Final task failures are reported once, redacted.
import * as Sentry from "@sentry/node";
import { tasks } from "@trigger.dev/sdk";
import { sentryOptions } from "@app/core/sentry";

let started = false;
export function initWorkerSentry(): void {
  if (started) return;
  started = true;
  Sentry.init(sentryOptions({ dsn: process.env.SENTRY_DSN, appEnv: process.env.APP_ENV ?? "local" }));
  tasks.onFailure(({ error, ctx }) => {
    Sentry.captureException(error, { tags: { task: ctx.task.id, run: ctx.run.id } });
  });
}
