// Follow-up due dates count from the user's "I sent it" on the email before (D168), never from drafting.
export function addBusinessDays(from: Date, days: number): Date {
  const d = new Date(from);
  let added = 0;
  while (added < days) {
    d.setUTCDate(d.getUTCDate() + 1);
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) added++;
  }
  return d;
}

export interface FollowUpTiming { follow_up_1_business_days: number; follow_up_2_business_days: number }

/**
 * The follow-up that becomes due when an email of `sentKind` is marked sent, and when. Follow-up 1 waits the engine's
 * follow_up_1_business_days after the first email; follow-up 2 waits the gap between the two engine values after
 * follow-up 1 (PMM: 5 and 10, so 5 business days each time).
 */
export function nextFollowUp(sentKind: string, sentAt: Date, t: FollowUpTiming, channel: "email" | "linkedin" = "email"): { kind: "follow_up_1" | "follow_up_2"; dueAt: Date } | null {
  // LinkedIn (D211): "initial" is the connection note and "follow_up_1" is the message for when the person accepts,
  // so it is ready as soon as the note is sent. The one follow-up after it waits the same gap as for email.
  if (sentKind === "initial" && channel === "linkedin") return { kind: "follow_up_1", dueAt: sentAt };
  if (sentKind === "initial") return { kind: "follow_up_1", dueAt: addBusinessDays(sentAt, t.follow_up_1_business_days) };
  if (sentKind === "follow_up_1") return { kind: "follow_up_2", dueAt: addBusinessDays(sentAt, Math.max(1, t.follow_up_2_business_days - t.follow_up_1_business_days)) };
  return null;
}
