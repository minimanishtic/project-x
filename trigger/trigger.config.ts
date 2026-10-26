// Trigger.dev v4 config. Docs (accessed 2026-10-04): https://trigger.dev/docs/config/config-file
import { defineConfig } from "@trigger.dev/sdk";

export default defineConfig({
  // Project "Project X" in the Minimanishtic Labs organization (D174). The ref is not a secret.
  project: process.env.TRIGGER_PROJECT_REF ?? "proj_rkhcxrshwzuagwqdfalb",
  dirs: ["./src/tasks"],
  build: {
    // pdfkit (under @react-pdf/renderer) loads its fonts through package.json subpath imports ("#standard-fonts/..."),
    // which break once bundled: every task that imports @app/docs crashed on load in the deployed worker (D177).
    // Externals are installed in the image at the node_modules version. https://trigger.dev/docs/config/config-file
    external: ["@react-pdf/renderer", "react"],
  },
  runtime: "node-24",
  // Agent steps can run several minutes; gates wait in checkpointed state and do not count toward this.
  maxDuration: 3600,
  retries: {
    enabledInDev: false,
    default: { maxAttempts: 3, minTimeoutInMs: 1000, maxTimeoutInMs: 30_000, factor: 2, randomize: true },
  },
});
