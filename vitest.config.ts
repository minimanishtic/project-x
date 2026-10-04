import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          include: ["packages/*/test/**/*.test.ts", "trigger/test/**/*.test.ts", "evals/test/**/*.test.ts", "apps/web/test/**/*.test.ts"],
          environment: "node",
          env: { FIXTURE_MODE: "replay", APP_ENV: "local" },
        },
      },
      {
        test: {
          name: "rls",
          include: ["supabase/tests/**/*.test.ts"],
          environment: "node",
          testTimeout: 30_000,
          hookTimeout: 60_000,
          fileParallelism: false,
        },
      },
    ],
  },
});
