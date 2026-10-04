import { describe, expect, it, vi } from "vitest";
import { createOpsAlerter } from "../src/ops";

const alert = { level: "critical" as const, kind: "failed_step_rate", title: "3% failed", details: { user: "a@b.com" } };
const fast = { sleep: async () => {}, random: () => 0 };

describe("ops alerter", () => {
  it("is a no-op with a log line when the webhook is unset", async () => {
    const log = vi.fn();
    const res = await createOpsAlerter({ webhookUrl: undefined, appEnv: "local", log }).send(alert);
    expect(res.delivered).toBe(false);
    expect(log.mock.calls[0]![0]).toContain("N8N_ALERT_WEBHOOK_URL unset");
  });

  it("posts a redacted payload", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("ok", { status: 200 }));
    const res = await createOpsAlerter({ webhookUrl: "https://n8n.example/hook", appEnv: "staging", fetchImpl }).send(alert);
    expect(res.delivered).toBe(true);
    const body = JSON.parse(fetchImpl.mock.calls[0]![1].body);
    expect(body).toMatchObject({ kind: "failed_step_rate", env: "staging", details: { user: "<EMAIL>" } });
  });

  it("retries 5xx and never throws", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("no", { status: 502 }));
    const log = vi.fn();
    const res = await createOpsAlerter({ webhookUrl: "https://n8n.example/hook", appEnv: "local", fetchImpl, retry: fast, log }).send(alert);
    expect(res.delivered).toBe(false);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });
});
