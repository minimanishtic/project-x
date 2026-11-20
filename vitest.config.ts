import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          include: ["packages/*/test/**/*.test.ts", "trigger/test/**/*.test.ts", "evals/test/**/*.test.ts", "apps/web/test/**/*.test.ts"],
          exclude: ["**/*.int.test.ts", "**/node_modules/**", "**/.claude/**"],
          environment: "node",
          env: { FIXTURE_MODE: "replay", APP_ENV: "local" },
        },
      },
      {
        test: {
          name: "rls",
          include: ["supabase/tests/**/*.test.ts", "**/test/**/*.int.test.ts"],
          // .claude/worktrees holds agent copies of the repo; their test files must not run here.
          exclude: ["**/node_modules/**", "**/.claude/**"],
          environment: "node",
          testTimeout: 30_000,
          hookTimeout: 60_000,
          fileParallelism: false,
        },
      },
    ],
  },
});
