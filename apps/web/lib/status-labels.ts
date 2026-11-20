// What a company's status is called on screen. Every async state is visible (CLAUDE.md): queued, running, needs you,
// retrying, failed, done. Audit W7 (2026-11-20): a deliberate stop used to be shown as "Failed: our team is on it",
// and a paused cycle left its companies on "Running". Keys are what shownStatus (lib/hold.ts) returns.
export const COMPANY_STATUS: Record<string, { label: string; tone: string }> = {
  proposed: { label: "Needs you", tone: "bg-amber-100 text-amber-900" },
  researching: { label: "Running: research", tone: "bg-blue-100 text-blue-900" },
  await_g3: { label: "Needs you: assignment", tone: "bg-amber-100 text-amber-900" },
  await_g4: { label: "Needs you: roles and CV", tone: "bg-amber-100 text-amber-900" },
  enriching: { label: "Running: finding contacts", tone: "bg-blue-100 text-blue-900" },
  drafting: { label: "Running: writing messages", tone: "bg-blue-100 text-blue-900" },
  await_g5: { label: "Needs you: messages", tone: "bg-amber-100 text-amber-900" },
  held: { label: "With our team: reviewing your drafts", tone: "bg-blue-100 text-blue-900" },
  sending: { label: "Sending", tone: "bg-blue-100 text-blue-900" },
  tracking: { label: "Sent: tracking replies", tone: "bg-green-100 text-green-900" },
  done: { label: "Done", tone: "bg-green-100 text-green-900" },
  failed: { label: "Failed: our team has been alerted", tone: "bg-red-100 text-red-900" },
  stopped: { label: "Stopped", tone: "bg-neutral-200 text-neutral-800" },
  "stopped:brief_not_approved": { label: "Stopped: no brief was approved", tone: "bg-neutral-200 text-neutral-800" },
  "stopped:needs_review": { label: "Stopped: with our team for a check", tone: "bg-neutral-200 text-neutral-800" },
  "stopped:data_source_refused": { label: "Stopped: a data source refused the request", tone: "bg-neutral-200 text-neutral-800" },
  paused: { label: "Not running: your search is on hold", tone: "bg-neutral-200 text-neutral-800" },
  rejected: { label: "Skipped", tone: "bg-neutral-100 text-neutral-700" },
  no_contact_available: { label: "No contact available this cycle", tone: "bg-neutral-100 text-neutral-700" },
  insufficient_evidence: { label: "Not enough public information for a credible plan", tone: "bg-neutral-100 text-neutral-700" },
  queued: { label: "Queued", tone: "bg-neutral-100 text-neutral-700" },
};

/**
 * What the company page says where the assignment would be, when there is none yet. Only a brief that is with our
 * team for review promises an email; a stopped or failed company says what happened instead.
 */
export function assignmentPlaceholder(shown: string): string {
  if (shown === "researching") return "Running: researching and writing.";
  if (shown === "paused") return "Your search is on hold, so this company is not being worked on.";
  if (shown === "stopped:brief_not_approved") return "No brief was approved in three versions, so we stopped work on this company. Nothing was sent.";
  if (shown === "stopped:needs_review") return "We stopped this company because a draft did not pass our checks. Our team has been alerted and will look at it.";
  if (shown === "stopped:data_source_refused") return "We stopped this company because a data source refused our request. Our team has been alerted.";
  if (shown === "stopped") return "We stopped work on this company. Our team has been alerted.";
  if (shown === "failed") return "Something went wrong on our side while working on this company. Our team has been alerted.";
  if (shown === "insufficient_evidence") return "We did not find enough public information to write a credible brief for this company.";
  if (shown === "no_contact_available") return "We found nobody to write to at this company this cycle.";
  return "Our team is reviewing it. You will get an email when it is ready.";
}
