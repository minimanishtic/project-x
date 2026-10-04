// In-memory stand-in for Trigger.dev waitpoint tokens (tests only).
import type { TokenRuntime } from "../src/gate";

export class MemoryTokens implements TokenRuntime {
  private waiters = new Map<string, (r: { ok: true; output: unknown } | { ok: false }) => void>();
  private completed = new Map<string, unknown>();
  private ids = new Map<string, string>();
  created: string[] = [];
  async createToken(opts: { idempotencyKey: string }) {
    let id = this.ids.get(opts.idempotencyKey);
    if (!id) {
      id = `waitpoint_${Math.random().toString(36).slice(2)}`;
      this.ids.set(opts.idempotencyKey, id);
      this.created.push(id);
    }
    return { id };
  }
  waitForToken(tokenId: string) {
    if (this.completed.has(tokenId)) return Promise.resolve({ ok: true as const, output: this.completed.get(tokenId) });
    return new Promise<{ ok: true; output: unknown } | { ok: false }>((resolve) => this.waiters.set(tokenId, resolve));
  }
  complete = async (tokenId: string, output: unknown) => {
    this.completed.set(tokenId, output);
    const w = this.waiters.get(tokenId);
    this.waiters.delete(tokenId);
    w?.({ ok: true, output });
  };
  timeout(tokenId: string) {
    this.waiters.get(tokenId)?.({ ok: false });
  }
}
