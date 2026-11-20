// Gate pattern (SPEC 12.3, D16). Pure orchestration over three small interfaces so it is testable without
// Trigger.dev cloud. Production bindings: trigger/src/runtime.ts (wait.createToken / wait.forToken) and
// trigger/src/stores.ts (Supabase).
import { COMPANY_GATES, GateDecision, type GateKind } from "@app/schemas";

export interface TokenRuntime {
  /** Same idempotency key returns the same token, so a retried run never opens a second gate. */
  createToken(opts: { timeout?: string; tags: string[]; idempotencyKey: string }): Promise<{ id: string }>;
  waitForToken(tokenId: string): Promise<{ ok: true; output: unknown } | { ok: false }>;
}

export interface GateStore {
  /** Insert the gate row; no-op if a row with this token already exists. */
  openGate(row: { campaignId: string; userCompanyId: string | null; kind: GateKind; tokenId: string; data?: unknown }): Promise<void>;
  markDecided(tokenId: string, decision: GateDecision): Promise<void>;
  /**
   * The decision already stored for this gate, or null (audit P2, P5). A run that starts again, including a new run
   * whose token runtime does not know the old key, takes the decision from here and does not open the gate again.
   */
  priorDecision?(gate: { campaignId: string; kind: GateKind; userCompanyId: string | null; round?: number }): Promise<unknown | null>;
  markTimedOut(tokenId: string): Promise<void>;
  pauseCampaign(campaignId: string, reason: "gate_timeout"): Promise<void>;
}

export interface GateNotifier {
  gateReady(input: { campaignId: string; kind: GateKind; userCompanyId: string | null }): Promise<void>;
}

export interface GateDeps {
  tokens: TokenRuntime;
  store: GateStore;
  notify: GateNotifier;
}

// D145: a gate waits for the user with no time limit; nothing moves ahead without their approval and nothing is assumed
// approved. A token created without a timeout never times out (https://trigger.dev/docs/wait-for-token, accessed
// 2026-10-20). Approving Gates 2 to 5 needs an active subscription (apps/web/lib/gates.ts), so an ended subscription
// stops new work. The timed-out branch below stays for tokens created before D145 with the old 7-day timeout.
export const GATE_TIMEOUT: string | undefined = undefined;

export class GateScopeError extends Error {}

export async function gate(
  deps: GateDeps,
  input: { campaignId: string; kind: GateKind; userCompanyId: string | null; data?: unknown; round?: number },
): Promise<GateDecision | null> {
  const isCompanyGate = COMPANY_GATES.includes(input.kind);
  if (isCompanyGate !== (input.userCompanyId !== null)) {
    throw new GateScopeError(`${input.kind} ${isCompanyGate ? "needs" : "must not have"} a userCompanyId (D16)`);
  }

  const prior = await deps.store.priorDecision?.(input);
  if (prior) {
    const decided = GateDecision.parse(prior);
    if (decided.kind === input.kind) return decided;
  }

  const token = await deps.tokens.createToken({
    ...(GATE_TIMEOUT ? { timeout: GATE_TIMEOUT } : {}),
    tags: [`campaign:${input.campaignId}`, `gate:${input.kind}`],
    // A re-opened gate (e.g. Gate 3 after a rejected draft) needs its own token: round is part of the key.
    idempotencyKey: `gate:${input.campaignId}:${input.kind}:${input.userCompanyId ?? "campaign"}${input.round && input.round > 1 ? `:r${input.round}` : ""}`,
  });
  await deps.store.openGate({ campaignId: input.campaignId, userCompanyId: input.userCompanyId, kind: input.kind, data: input.data, tokenId: token.id });
  await deps.notify.gateReady(input);

  const res = await deps.tokens.waitForToken(token.id);
  if (!res.ok) {
    await deps.store.markTimedOut(token.id);
    await deps.store.pauseCampaign(input.campaignId, "gate_timeout");
    return null;
  }
  const decision = GateDecision.parse(res.output);
  if (decision.kind !== input.kind) throw new Error(`gate ${input.kind} received a ${decision.kind} decision`);
  await deps.store.markDecided(token.id, decision);
  return decision;
}
