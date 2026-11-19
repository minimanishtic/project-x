// Collision control (SPEC 15, D20). Pure decision; the stage reads touches from contact_touches.
//  - One outreach per contact per 30 days across all users.
//  - Max 2 users contacting the same function head at a company per week.
//  - Blocked contact: move to the next stakeholder-map title. None available: company becomes no_contact_available.
export const CONTACT_COOLDOWN_DAYS = 30;
export const FUNCTION_HEAD_WEEKLY_USERS = 2;

export interface ContactCandidate {
  id: string;
  title: string;
  /** Position in the engine stakeholder map (1 = most senior target). */
  priority: number;
  email: string | null;
  emailVerified: boolean;
}

export interface TouchInfo {
  /** Last time any user contacted this person. */
  lastTouchedAt: string | null;
  /** Distinct users who contacted this person in the last 7 days. */
  usersThisWeek: number;
}

export interface CollisionResult {
  picked: ContactCandidate[];
  blocked: { candidate: ContactCandidate; reason: string }[];
  noContactAvailable: boolean;
}

/**
 * `channel` (D211): "email" (default) needs a verified email and checks the suppression list by email. "linkedin"
 * needs no email; the suppression list is checked with the candidate's id, which is the person's profile link.
 */
export function pickContacts(
  candidates: ContactCandidate[],
  touches: (id: string) => TouchInfo,
  suppressed: (key: string) => boolean,
  opts: { min: number; max: number; now: Date; functionHeadPriorityMax: number; channel?: "email" | "linkedin" },
): CollisionResult {
  const picked: ContactCandidate[] = [];
  const blocked: CollisionResult["blocked"] = [];
  const ordered = [...candidates].sort((a, b) => a.priority - b.priority);
  const byEmail = (opts.channel ?? "email") === "email";
  for (const c of ordered) {
    if (picked.length >= opts.max) break;
    if (byEmail && (!c.email || !c.emailVerified)) {
      blocked.push({ candidate: c, reason: "no verified email" });
      continue;
    }
    if (suppressed(byEmail ? c.email!.toLowerCase() : c.id)) {
      blocked.push({ candidate: c, reason: "on the suppression list" });
      continue;
    }
    const t = touches(c.id);
    if (t.lastTouchedAt && opts.now.getTime() - Date.parse(t.lastTouchedAt) < CONTACT_COOLDOWN_DAYS * 86_400_000) {
      blocked.push({ candidate: c, reason: "contacted by a user in the last 30 days" });
      continue;
    }
    if (c.priority <= opts.functionHeadPriorityMax && t.usersThisWeek >= FUNCTION_HEAD_WEEKLY_USERS) {
      blocked.push({ candidate: c, reason: "function head already contacted by 2 users this week" });
      continue;
    }
    picked.push(c);
  }
  return { picked, blocked, noContactAvailable: picked.length === 0 };
}
