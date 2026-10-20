// Trigger.dev v4 bindings for the gate helper.
// Docs (accessed 2026-10-04): https://trigger.dev/docs/wait-for-token
import { wait } from "@trigger.dev/sdk";
import type { TokenRuntime } from "./gate";

export const triggerTokens: TokenRuntime = {
  async createToken(opts) {
    // No timeout: the token waits until completed (D145).
    const t = await wait.createToken({ ...(opts.timeout ? { timeout: opts.timeout } : {}), tags: opts.tags, idempotencyKey: opts.idempotencyKey });
    return { id: t.id };
  },
  async waitForToken(tokenId) {
    const res = await wait.forToken<unknown>(tokenId);
    return res.ok ? { ok: true, output: res.output } : { ok: false };
  },
};
