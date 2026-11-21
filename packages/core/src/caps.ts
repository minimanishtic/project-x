// Cost caps (SPEC 2, 11.5, 16). Pure decisions; the guards that read the ledger live in packages/integrations.
export type BudgetState = "ok" | "pause" | "stop";

/** 100% of budget pauses the campaign and alerts admin; 150% is a hard stop. */
export function budgetState(spentUsd: number, budgetUsd: number): BudgetState {
  if (budgetUsd <= 0) return "stop";
  if (spentUsd >= budgetUsd * 1.5) return "stop";
  if (spentUsd >= budgetUsd) return "pause";
  return "ok";
}

export class BudgetExceededError extends Error {
  constructor(
    public readonly scope: "dev" | "campaign",
    public readonly state: Exclude<BudgetState, "ok">,
    public readonly spentUsd: number,
    public readonly limitUsd: number,
    public readonly campaignId: string | null = null,
  ) {
    super(
      scope === "dev"
        ? `DEV_MAX_LLM_USD reached: live LLM spend $${spentUsd.toFixed(4)} of $${limitUsd.toFixed(2)}. Finish on fixtures.`
        : `Campaign ${campaignId} at ${Math.round((spentUsd / limitUsd) * 100)}% of its $${limitUsd} budget (${state}).`,
    );
    this.name = "BudgetExceededError";
  }
}

/** Per-cycle caps (SPEC 16, D17). */
export const CYCLE_CAPS = {
  approvedCompanies: 15,
  candidateCompanies: 40,
  assignments: 15,
  tailoredCvs: 10,
  // D119: up to 2 contacts per company at a time, never 3 or more (15 companies x 2).
  enrichedContacts: 30,
  contactsPerCompanyMin: 1,
  contactsPerCompanyMax: 2,
  initialEmails: 30,
  followUpsPerContact: 2,
  sendsPerMailboxPerDay: 10,
  webSearchesPerCompany: 8,
} as const;

/**
 * CV parses a user may start in any 24 hours (audit W3). Each parse is a paid model run and happens outside a
 * campaign, where no campaign budget applies; five covers a few corrected uploads.
 */
// Manish confirmed 5 on 2026-11-21 (Q66, D227). One read costs under a cent, so the limit is about $1 a month at most.
export const CV_PARSES_PER_DAY = 5;
