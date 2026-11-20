// Concierge hold (C5): a company gate (Gates 3 to 5) is held while its drafts are with our team. The gate has no
// ready_at until an admin releases them (trigger/src/notify.ts), so the user is not asked to act on it yet.
const COMPANY_GATE_KINDS = new Set(["g3", "g4", "g5"]);

export interface GateRow {
  kind: string;
  user_company_id: string | null;
  ready_at: string | null;
}

export function isHeld(g: GateRow): boolean {
  return COMPANY_GATE_KINDS.has(g.kind) && g.user_company_id !== null && g.ready_at === null;
}

/** user_company ids whose waiting gate is held for review. */
export function heldCompanyIds(gates: GateRow[]): Set<string> {
  return new Set(gates.filter(isHeld).map((g) => g.user_company_id!));
}

const WORKING = new Set(["researching", "enriching", "drafting"]);

/**
 * Status to show the user (keys of COMPANY_STATUS in lib/status-labels.ts): "held" instead of "Needs you" while our
 * team reviews the drafts; a deliberate stop with its reason; and "paused" for work that is not running because the
 * cycle is paused (audit W7).
 */
export function shownStatus(status: string, held: Set<string>, userCompanyId: string, opts: { stopReason?: string | null; campaignPaused?: boolean } = {}): string {
  if (held.has(userCompanyId) && status.startsWith("await_g")) return "held";
  if (status === "stopped") return opts.stopReason ? `stopped:${opts.stopReason}` : "stopped";
  if (opts.campaignPaused && WORKING.has(status)) return "paused";
  return status;
}
