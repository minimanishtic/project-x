// Ops alerts (BUILD_PLAN 0.14, SPEC 17): app -> n8n webhook -> Slack. Off the critical path: never throws.
import { redact } from "@app/core";
import { classifyHttpStatus, VendorError } from "../base/errors";
import { withRetry, type RetryOptions } from "../base/retry";

export type AlertLevel = "info" | "warning" | "critical";

export interface OpsAlert {
  level: AlertLevel;
  /** Stable machine key, e.g. "failed_step_rate", "cost_over_budget" (SPEC 17 table). */
  kind: string;
  title: string;
  details?: Record<string, unknown>;
}

export interface OpsAlerter {
  send(alert: OpsAlert): Promise<{ delivered: boolean }>;
}

export function createOpsAlerter(opts: {
  webhookUrl: string | undefined;
  appEnv: string;
  fetchImpl?: typeof fetch;
  retry?: RetryOptions;
  log?: (line: string) => void;
}): OpsAlerter {
  const log = opts.log ?? ((l) => console.warn(l));
  const doFetch = opts.fetchImpl ?? fetch;
  return {
    async send(alert) {
      const payload = redact({ ...alert, env: opts.appEnv, at: new Date().toISOString() });
      if (!opts.webhookUrl) {
        log(`[ops-alert skipped: N8N_ALERT_WEBHOOK_URL unset] ${payload.level} ${payload.kind}: ${payload.title}`);
        return { delivered: false };
      }
      try {
        await withRetry(async () => {
          const res = await doFetch(opts.webhookUrl!, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(10_000),
          });
          if (!res.ok) throw new VendorError(`n8n webhook ${res.status}`, "n8n", classifyHttpStatus(res.status), res.status);
        }, { maxAttempts: 3, ...opts.retry });
        return { delivered: true };
      } catch (err) {
        log(`[ops-alert failed] ${payload.kind}: ${err instanceof Error ? err.message : String(err)}`);
        return { delivered: false };
      }
    },
  };
}
