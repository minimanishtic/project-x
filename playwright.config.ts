// Browser e2e (BUILD_PLAN 2.9) against the local stack: web (next dev), local worker (demo model), Supabase local.
// Keys come from `supabase status` and are passed as process env; no .env file is read or written.
import { execFileSync } from "node:child_process";
import { defineConfig, devices } from "@playwright/test";

const status = JSON.parse(execFileSync("pnpm", ["exec", "supabase", "status", "-o", "json"], { encoding: "utf8" }).replace(/^[^{]*/, "")) as Record<string, string>;
const WEB_PORT = 3200;
const env = {
  APP_ENV: "local",
  LLM_MODE: "demo",
  FIXTURE_MODE: "replay",
  NEXT_PUBLIC_APP_URL: `http://localhost:${WEB_PORT}`,
  NEXT_PUBLIC_SUPABASE_URL: status.API_URL!,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY!,
  SUPABASE_SECRET_KEY: status.SECRET_KEY!,
  SUPABASE_DB_URL: status.DB_URL!,
  LOCAL_WORKER_PORT: "3901",
  MAILPIT_URL: status.MAILPIT_URL ?? "http://127.0.0.1:54324",
  // Empty, not unset: next dev loads apps/web/.env.local only for unset keys, and a Razorpay key there would hide the
  // local test subscription this test pays with.
  RAZORPAY_KEY_ID: "",
};
Object.assign(process.env, env);

// By default the site runs in development mode, where a page is built the first time it is opened. On a busy laptop
// that first build can take longer than a test waits (2026-11-23: over a minute per page at a load of 20).
// E2E_BUILD=1 builds the site once and serves the finished pages, so every page answers at once: `E2E_BUILD=1 pnpm e2e`.
const WEB = process.env.E2E_BUILD
  ? `pnpm --filter @app/web exec next build && pnpm --filter @app/web exec next start --port ${WEB_PORT}`
  : `pnpm --filter @app/web exec next dev --port ${WEB_PORT}`;

export default defineConfig({
  testDir: "e2e",
  timeout: 10 * 60_000,
  expect: { timeout: 60_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: env.NEXT_PUBLIC_APP_URL, trace: "retain-on-failure", ...devices["Desktop Chrome"] },
  webServer: [
    { command: "pnpm dev:worker", url: "http://127.0.0.1:3901/health", env, reuseExistingServer: false, timeout: 120_000 },
    { command: WEB, url: `http://localhost:${WEB_PORT}/`, env, reuseExistingServer: false, timeout: 900_000 },
  ],
});
