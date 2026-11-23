// What a company's status is called on screen. Every async state is visible (CLAUDE.md): queued, running, needs you,
// retrying, failed, done. Audit W7 (2026-11-20): a deliberate stop used to be shown as "Failed: our team is on it",
// and a paused cycle left its companies on "Running". Keys are what shownStatus (lib/hold.ts) returns.
/** The five states a user sees, each with its own colour (app/globals.css): needs you, running, done, failed, idle. */
export type Tone = "needs" | "running" | "done" | "failed" | "idle";

export const COMPANY_STATUS: Record<string, { label: string; tone: Tone }> = {
  proposed: { label: "Needs you", tone: "needs" },
  researching: { label: "Running: research", tone: "running" },
  await_g3: { label: "Needs you: assignment", tone: "needs" },
  await_g4: { label: "Needs you: roles and CV", tone: "needs" },
  enriching: { label: "Running: finding contacts", tone: "running" },
  drafting: { label: "Running: writing messages", tone: "running" },
  await_g5: { label: "Needs you: messages", tone: "needs" },
  held: { label: "With our team: reviewing your drafts", tone: "running" },
  sending: { label: "Sending", tone: "running" },
  tracking: { label: "Sent: tracking replies", tone: "done" },
  done: { label: "Done", tone: "done" },
  failed: { label: "Failed: our team has been alerted", tone: "failed" },
  stopped: { label: "Stopped", tone: "idle" },
  "stopped:brief_not_approved": { label: "Stopped: no brief was approved", tone: "idle" },
  "stopped:needs_review": { label: "Stopped: with our team for a check", tone: "idle" },
  "stopped:data_source_refused": { label: "Stopped: a data source refused the request", tone: "idle" },
  paused: { label: "Not running: your search is on hold", tone: "idle" },
  rejected: { label: "Skipped", tone: "idle" },
  no_contact_available: { label: "No contact available this cycle", tone: "idle" },
  insufficient_evidence: { label: "Not enough public information for a credible plan", tone: "idle" },
  queued: { label: "Queued", tone: "idle" },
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

/** What a message's status is called on screen (the messages page and Pipeline). Keys are outreach_messages.status. */
export const MESSAGE_STATUS: Record<string, { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "idle" },
  admin_review: { label: "With our team", tone: "running" },
  approved: { label: "Ready to send", tone: "needs" },
  scheduled: { label: "Scheduled", tone: "running" },
  sending: { label: "Sending", tone: "running" },
  send_unknown: { label: "Check if it was sent", tone: "needs" },
  sent: { label: "Sent", tone: "done" },
  skipped: { label: "Skipped", tone: "idle" },
  cancelled: { label: "Cancelled", tone: "idle" },
  bounced: { label: "Bounced", tone: "failed" },
};
