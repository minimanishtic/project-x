// Resend (D11) for product notifications. Docs (accessed 2026-10-05): https://resend.com/docs/api-reference/emails/send-email
// POST https://api.resend.com/emails, Authorization: Bearer, Idempotency-Key header (24 h).
// Safety rail (CLAUDE.md): outside production, email goes only to EMAIL_ALLOWLIST; everything else is logged and skipped.
import { callVendor, type AdapterRuntime, type CallContext } from "../base/call";
import { classifyHttpStatus, VendorError } from "../base/errors";
import type { Fetch } from "../jobs/ats";

export interface Notification {
  to: string;
  subject: string;
  text: string;
  idempotencyKey: string;
}

export type SendOutcome = { sent: true; id: string } | { sent: false; reason: "not_allowlisted" | "no_key" | "no_sender" };

export class ResendAdapter {
  constructor(
    private readonly rt: AdapterRuntime,
    private readonly cfg: { apiKey: string | undefined; from: string | undefined; appEnv: string; allowlist: string[] },
    private readonly log: (line: string) => void = (l) => console.info(l),
    private readonly fetchImpl: Fetch = fetch,
  ) {}

  allowed(to: string): boolean {
    return this.cfg.appEnv === "production" || this.cfg.allowlist.includes(to.trim().toLowerCase());
  }

  async send(n: Notification, ctx: CallContext): Promise<SendOutcome> {
    if (!this.allowed(n.to)) {
      this.log(`[email skipped: not in EMAIL_ALLOWLIST outside production] ${n.subject}`);
      return { sent: false, reason: "not_allowlisted" };
    }
    if (!this.cfg.apiKey) {
      this.log(`[email skipped: NEEDS-KEY RESEND_API_KEY] ${n.subject}`);
      return { sent: false, reason: "no_key" };
    }
    if (!this.cfg.from) {
      this.log(`[email skipped: NOTIFY_FROM_EMAIL unset] ${n.subject}`);
      return { sent: false, reason: "no_sender" };
    }
    const id = await callVendor(this.rt, {
      vendor: "resend",
      operation: "send",
      request: { idempotencyKey: n.idempotencyKey },
      ctx,
      live: async () => {
        const res = await this.fetchImpl("https://api.resend.com/emails", {
          method: "POST",
          headers: { authorization: `Bearer ${this.cfg.apiKey}`, "content-type": "application/json", "Idempotency-Key": n.idempotencyKey.slice(0, 256) },
          body: JSON.stringify({ from: this.cfg.from, to: [n.to], subject: n.subject, text: n.text }),
          signal: AbortSignal.timeout(15_000),
        });
        if (!res.ok) throw new VendorError(`resend HTTP ${res.status}`, "resend", classifyHttpStatus(res.status), res.status);
        const data = (await res.json()) as { id: string };
        return { result: data.id, units: 1, costUsd: 0 };
      },
    });
    return { sent: true, id };
  }
}
