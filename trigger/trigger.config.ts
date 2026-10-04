// Trigger.dev v4 config. Docs (accessed 2026-10-04): https://trigger.dev/docs/config/config-file
import { defineConfig } from "@trigger.dev/sdk";

export default defineConfig({
  // NEEDS-KEY: TRIGGER_PROJECT_REF (Trigger.dev project, Phase 0 input).
  project: process.env.TRIGGER_PROJECT_REF ?? "proj_NEEDS_KEY",
  dirs: ["./src/tasks"],
  runtime: "node-24",
  // Agent steps can run several minutes; gates wait in checkpointed state and do not count toward this.
  maxDuration: 3600,
  retries: {
    enabledInDev: false,
    default: { maxAttempts: 3, minTimeoutInMs: 1000, maxTimeoutInMs: 30_000, factor: 2, randomize: true },
  },
});
