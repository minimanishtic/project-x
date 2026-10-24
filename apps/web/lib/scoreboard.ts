// Effort scoreboard on /app (D166): what the user controls first; replies as a plain count, never a rate.
const RESEARCHED = ["await_g3", "await_g4", "enriching", "drafting", "await_g5", "sending", "tracking", "done", "no_contact_available"];
const BRIEF_APPROVED = RESEARCHED.filter((s) => s !== "await_g3");

export function effortStats(
  companies: { status: string }[],
  messages: { kind: string; status: string; reply_type: string | null }[],
): { researched: number; briefsApproved: number; sent: number; replies: number } {
  const initials = messages.filter((m) => m.kind === "initial" && m.status === "sent");
  return {
    researched: companies.filter((c) => RESEARCHED.includes(c.status)).length,
    briefsApproved: companies.filter((c) => BRIEF_APPROVED.includes(c.status)).length,
    sent: messages.filter((m) => m.status === "sent").length,
    replies: initials.filter((m) => m.reply_type).length,
  };
}
