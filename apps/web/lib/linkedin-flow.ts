// What the product asks after a LinkedIn invitation is marked sent (Q71, D238).
//
// The order is: did they accept, the message with the brief, a reply, the one follow-up. On LinkedIn "initial" is the
// invitation, "follow_up_1" is the message for when they accept and "follow_up_2" is the follow-up (D211). The message
// for when they accept is the only one that carries the brief (the note says nothing about it, D237), so a reply is
// asked for only once it has gone out, and a reply recorded before that does not take it away.

export interface LaterMessage {
  id: string;
  kind: string;
  status: string;
  body: string;
  eligible_at: string | null;
}

export type LinkedInStep =
  /** The message with the brief is still a draft. `replied`: a reply came before it went out; offer it all the same. */
  | { step: "ask_accepted"; briefId: string; replied: boolean }
  /** They accepted: show the message with the brief to copy and send. */
  | { step: "send_brief"; brief: LaterMessage }
  /** The message with the brief went out (or there is none): ask for a reply; `followUp` is the one still to come. */
  | { step: "await_reply"; followUp: LaterMessage | null }
  /** There is a reply and nothing left to send. */
  | { step: "done" };

const SHOWN = ["approved", "send_unknown"];

export function linkedInStep(initial: { reply_type: string | null }, later: LaterMessage[]): LinkedInStep {
  const brief = later.find((m) => m.kind === "follow_up_1");
  if (brief?.status === "draft") return { step: "ask_accepted", briefId: brief.id, replied: !!initial.reply_type };
  if (brief && SHOWN.includes(brief.status)) return { step: "send_brief", brief };
  if (initial.reply_type) return { step: "done" };
  const followUp = later.find((m) => m.kind === "follow_up_2" && (m.status === "draft" || SHOWN.includes(m.status)));
  return { step: "await_reply", followUp: followUp ?? null };
}
