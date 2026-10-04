// Phase 0 exit check helper: sends one test error to Sentry and one test trace to Langfuse.
// Needs SENTRY_DSN and LANGFUSE_PUBLIC_KEY / LANGFUSE_SECRET_KEY / LANGFUSE_BASE_URL in the environment.
// Run: pnpm smoke:observability   (prints the Sentry event id and Langfuse trace id to look up)
import * as Sentry from "@sentry/node";
import { sentryOptions } from "@app/core/sentry";
import { createTracer } from "@app/integrations/langfuse";

async function main() {
  const appEnv = process.env.APP_ENV ?? "local";
  const missing = ["SENTRY_DSN", "LANGFUSE_PUBLIC_KEY", "LANGFUSE_SECRET_KEY"].filter((k) => !process.env[k]);
  if (missing.length) {
    console.log(`NEEDS-KEY: ${missing.join(", ")}. Nothing sent.`);
    process.exitCode = 2;
    return;
  }
  Sentry.init(sentryOptions({ dsn: process.env.SENTRY_DSN, appEnv }));
  const eventId = Sentry.captureException(new Error("phase-0 smoke test error (safe to ignore)"));
  await Sentry.flush(5000);
  console.log(`Sentry event id: ${eventId}`);

  const tracer = createTracer({
    LANGFUSE_PUBLIC_KEY: process.env.LANGFUSE_PUBLIC_KEY,
    LANGFUSE_SECRET_KEY: process.env.LANGFUSE_SECRET_KEY,
    LANGFUSE_BASE_URL: process.env.LANGFUSE_BASE_URL,
    APP_ENV: appEnv,
  });
  const t = tracer.trace("phase-0-smoke", { purpose: "exit check" });
  t.generation({ name: "smoke", model: "none", usage: { input: 1, output: 1 }, costUsd: 0 });
  t.end();
  await tracer.shutdown();
  console.log(`Langfuse trace id: ${t.traceId}`);
}
void main();
