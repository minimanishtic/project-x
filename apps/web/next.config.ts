import { withSentryConfig } from "@sentry/nextjs/config";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript source.
  transpilePackages: ["@app/core", "@app/schemas", "@app/integrations", "@app/agents", "@app/engines", "@app/docs", "@app/trigger"],
  // Native or worker-heavy packages stay external on the server.
  serverExternalPackages: ["@react-pdf/renderer", "unpdf", "mammoth", "@opentelemetry/sdk-node", "@langfuse/otel"],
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
