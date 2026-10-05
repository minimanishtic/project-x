// Phase 3 exit check: mobile LCP on key pages (target 2.5 s). Runs against a production build (`next start`).
// Lighthouse-like mobile conditions through Chrome DevTools Protocol: Moto G-class viewport, 4x CPU slowdown,
// 150 ms RTT, 1.6 Mbps down. Signs in through the real magic link flow (Mailpit), so authenticated pages are measured.
// Usage: pnpm lcp [--email <existing user>] (defaults to the most recent e2e user, who has a full cycle of data).
import { chromium, devices } from "@playwright/test";
import pg from "pg";

const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3200";
const mailpit = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";
const arg = process.argv.indexOf("--email");

async function magicLink(to: string, after: number): Promise<string> {
  for (let i = 0; i < 60; i++) {
    const list = (await (await fetch(`${mailpit}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`)).json()) as { messages?: { ID: string; Created: string }[] };
    const m = list.messages?.find((x) => Date.parse(x.Created) >= after);
    if (m) {
      const msg = (await (await fetch(`${mailpit}/api/v1/message/${m.ID}`)).json()) as { Text?: string; HTML?: string };
      const link = `${msg.Text}\n${msg.HTML}`.match(/https?:\/\/[^\s"'<>]+\/auth\/v1\/verify[^\s"'<>]+/)?.[0];
      if (link) return link.replace(/&amp;/g, "&");
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("no magic link email");
}

async function main() {
  const db = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL });
  await db.connect();
  const email: string =
    arg > 0 ? process.argv[arg + 1]! : (await db.query(`select email from profiles where email like 'e2e-%' order by created_at desc limit 1`)).rows[0]?.email;
  if (!email) throw new Error("no e2e user found; run pnpm e2e first or pass --email");
  const uc = (await db.query(`select uc.id from user_companies uc join campaigns c on c.id=uc.campaign_id join profiles p on p.user_id=c.user_id where p.email=$1 limit 1`, [email])).rows[0]?.id as string | undefined;
  await db.end();

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices["Moto G4"] });
  const page = await ctx.newPage();
  const t0 = Date.now() - 1000;
  await page.goto(`${base}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Email me a sign-in link" }).click();
  await page.goto(await magicLink(email, t0));
  await page.waitForURL(/\/(app|onboarding)/);

  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true }); // cold cache on every load, like Lighthouse
  await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

  const pages = ["/login", "/app", "/app/shortlist", "/app/outreach", "/app/pipeline", "/app/settings", ...(uc ? [`/app/company/${uc}`] : [])];
  const results: { path: string; lcpMs: number | null; overflowPx: number; pass: boolean }[] = [];
  for (const path of pages) {
    const samples: number[] = [];
    for (let i = 0; i < 3; i++) {
      await page.goto(`${base}${path}`, { waitUntil: "load" });
      const lcp = await page.evaluate(
        () =>
          new Promise<number | null>((resolve) => {
            let last: number | null = null;
            new PerformanceObserver((l) => {
              for (const e of l.getEntries()) last = e.startTime;
            }).observe({ type: "largest-contentful-paint", buffered: true });
            setTimeout(() => resolve(last), 1500);
          }),
      );
      if (lcp !== null) samples.push(lcp);
    }
    // Mobile QA: nothing may scroll sideways at phone width.
    const overflowPx = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    samples.sort((a, b) => a - b);
    const median = samples.length ? Math.round(samples[Math.floor(samples.length / 2)]!) : null;
    results.push({ path: path.replace(/[0-9a-f-]{36}/, "[id]"), lcpMs: median, overflowPx, pass: median !== null && median <= 2500 && overflowPx <= 0 });
  }
  await browser.close();
  console.log(JSON.stringify({ conditions: "Moto G4 viewport, 4x CPU, 150 ms RTT, 1.6 Mbps, cold cache, median of 3", results }, null, 2));
  if (results.some((r) => !r.pass)) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
