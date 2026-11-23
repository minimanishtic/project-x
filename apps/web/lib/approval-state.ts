// What the messages page shows between the user's approval at the last review step and the background run applying it.
// The decision is saved at once; the run that waits on the gate picks it up some seconds later (11 on staging,
// 2026-11-23) and only then marks the messages approved and moves the company on.

export type ApprovalState =
  /** Nothing is pending. */
  | "none"
  /** Decided, not applied yet: say so and refresh until it is. */
  | "applying"
  /** Decided a while ago and still not applied: say so, and stop refreshing. */
  | "slow";

export const APPLY_SLOW_AFTER_MS = 2 * 60_000;

export function approvalState(companyStatus: string, gate: { status: string; decided_at: string | null } | null, now: Date): ApprovalState {
  if (companyStatus !== "await_g5" || gate?.status !== "decided" || !gate.decided_at) return "none";
  return now.getTime() - Date.parse(gate.decided_at) > APPLY_SLOW_AFTER_MS ? "slow" : "applying";
}
