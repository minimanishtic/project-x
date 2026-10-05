import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source.
  transpilePackages: ["@app/core", "@app/schemas", "@app/integrations"],
  // Heavy server-only SDKs stay external (the web app never runs workflow code; D70).
  serverExternalPackages: ["@opentelemetry/sdk-node", "@langfuse/otel", "@trigger.dev/sdk", "stripe"],
  poweredByHeader: false,
};

// Source map upload only runs when SENTRY_AUTH_TOKEN, SENTRY_ORG and SENTRY_PROJECT are set (NEEDS-KEY in CI/deploy).
export default withSentryConfig(nextConfig, {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  widenClientFileUpload: true,
});
