// Razorpay webhook reply-time check (D129, BUILD_PLAN S.3 launch path). Sends signed requests to a deployed webhook
// route and measures the time to the reply, which includes starting the Trigger.dev run (the only network call left in
// the request). Razorpay times out at 5 seconds (https://razorpay.com/docs/webhooks/faqs.md).
//   pnpm webhook:timing --url https://<app>.vercel.app [--count 20] [--gap-ms 500] [--label warm|cold]
// Signs with RAZORPAY_WEBHOOK_SECRET from the environment (it must match the deployment's). Never prints the secret.
// Each request is a `timing.check` event with a unique id: the route verifies it and starts a `razorpay-event` run,
// which records it in processed_events and ignores it (not a subscription event).
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { razorpaySignature } from "@app/integrations/razorpay";

export interface TimingSummary {
  count: number;
  ok: number;
  p50: number;
  p95: number;
  max: number;
  pass: boolean;
}

/** Pass: every reply 200 with a run id, the slowest under 5000 ms, and 95% under 2000 ms. */
export function summarize(samples: { ms: number; ok: boolean }[]): TimingSummary {
  const ms = samples.map((s) => s.ms).sort((a, b) => a - b);
  const pick = (q: number) => (ms.length ? ms[Math.min(ms.length - 1, Math.ceil(q * ms.length) - 1)]! : 0);
  const ok = samples.filter((s) => s.ok).length;
  const max = ms.at(-1) ?? 0;
  const p95 = pick(0.95);
  return { count: samples.length, ok, p50: pick(0.5), p95, max, pass: samples.length > 0 && ok === samples.length && max < 5000 && p95 < 2000 };
}

function arg(name: string, fallback?: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
}

async function main() {
  const base = arg("url");
  if (!base) throw new Error("usage: pnpm webhook:timing --url https://<app>.vercel.app [--count 20] [--gap-ms 500] [--label warm|cold]");
  const url = base.endsWith("/api/webhooks/razorpay") ? base : `${base.replace(/\/$/, "")}/api/webhooks/razorpay`;
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) throw new Error("NEEDS-KEY: RAZORPAY_WEBHOOK_SECRET (the deployment's test-mode webhook secret)");
  const count = Number(arg("count", "20"));
  const gap = Number(arg("gap-ms", "500"));
  const label = arg("label", "warm");
  const samples: { ms: number; ok: boolean }[] = [];
  for (let i = 0; i < count; i++) {
    const id = `timing${Date.now()}x${i}`;
    const body = JSON.stringify({ entity: "event", event: "timing.check", contains: [], payload: {}, created_at: Math.floor(Date.now() / 1000) });
    const started = performance.now();
    let ok = false;
    let status = 0;
    try {
      const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-razorpay-signature": razorpaySignature(body, secret), "x-razorpay-event-id": id }, body });
      status = res.status;
      const json = (await res.json().catch(() => ({}))) as { run?: string };
      ok = res.status === 200 && !!json.run;
    } catch {
      // network error: ok stays false
    }
    const ms = Math.round(performance.now() - started);
    samples.push({ ms, ok });
    console.log(`${String(i + 1).padStart(2)} ${status || "ERR"} ${ms} ms${ok ? "" : "  (no run started)"}`);
    if (gap > 0 && i < count - 1) await new Promise((r) => setTimeout(r, gap));
  }
  const s = summarize(samples);
  console.log(`\n${label}: ${s.ok}/${s.count} started a run; p50 ${s.p50} ms, p95 ${s.p95} ms, max ${s.max} ms -> ${s.pass ? "PASS" : "FAIL"} (max < 5000, p95 < 2000)`);
  if (!s.pass) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  });
}
