// Subscription access rule (SPEC 8, D18, D126). One rule for the web app and the workflow.
// Access: active or trialing; or a Razorpay subscription in `pending` (a renewal failed and Razorpay is retrying),
// which keeps access until Razorpay gives up (`halted`). In every case the paid period must not have ended.
export interface AccessRow {
  provider?: string | null;
  status: string;
  provider_status?: string | null;
  current_period_end: string | null;
}

export function grantsAccess(row: AccessRow | null | undefined, now = new Date()): boolean {
  if (!row) return false;
  const retrying = row.provider === "razorpay" && row.provider_status === "pending";
  if (!["active", "trialing"].includes(row.status) && !retrying) return false;
  return !row.current_period_end || Date.parse(row.current_period_end) > now.getTime();
}
