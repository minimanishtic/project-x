// Gate pattern (SPEC 12.3, D16). Pure orchestration over three small interfaces so it is testable without
// Trigger.dev cloud. Production bindings: trigger/src/runtime.ts (wait.createToken / wait.forToken) and
// trigger/src/stores.ts (Supabase).
import { COMPANY_GATES, GateDecision, type GateKind } from "@app/schemas";

export interface TokenRuntime {
  /** Same idempotency key returns the same token, so a retried run never opens a second gate. */
  createToken(opts: { timeout: string; tags: string[]; idempotencyKey: string }): Promise<{ id: string }>;
  waitForToken(tokenId: string): Promise<{ ok: true; output: unknown } | { ok: false }>;
}

export interface GateStore {
  /** Insert the gate row; no-op if a row with this token already exists. */
  openGate(row: { campaignId: string; userCompanyId: string | null; kind: GateKind; tokenId: string; data?: unknown }): Promise<void>;
  markDecided(tokenId: string, decision: GateDecision): Promise<void>;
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

export const GATE_TIMEOUT = "7d"; // SPEC 4.2: campaign pauses after 7 days

export class GateScopeError extends Error {}

export async function gate(
  deps: GateDeps,
  input: { campaignId: string; kind: GateKind; userCompanyId: string | null; data?: unknown },
): Promise<GateDecision | null> {
  const isCompanyGate = COMPANY_GATES.includes(input.kind);
  if (isCompanyGate !== (input.userCompanyId !== null)) {
    throw new GateScopeError(`${input.kind} ${isCompanyGate ? "needs" : "must not have"} a userCompanyId (D16)`);
  }

  const token = await deps.tokens.createToken({
    timeout: GATE_TIMEOUT,
    tags: [`campaign:${input.campaignId}`, `gate:${input.kind}`],
    idempotencyKey: `gate:${input.campaignId}:${input.kind}:${input.userCompanyId ?? "campaign"}`,
  });
  await deps.store.openGate({ ...input, tokenId: token.id });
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
