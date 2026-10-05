// When a mailbox may send its next email (BUILD_PLAN 4.2, SPEC 13). Pure; the dispatcher calls it once per tick.
// Rules: weekdays 09:00 to 17:00 in the recipient's timezone; at most `cap` sends per rolling 24 h per mailbox;
// at least MIN_GAP_MIN minutes between sends plus a per-message jitter so sends do not land on a fixed rhythm.

export const BUSINESS_START_HOUR = 9;
export const BUSINESS_END_HOUR = 17;
export const MIN_GAP_MIN = 20;
export const JITTER_MAX_MIN = 20;

/** Default timezone per market. Company HQ wins; the user's own timezone is the fallback (D79). */
const MARKET_TZ: Record<string, string> = { US: "America/New_York", IN: "Asia/Kolkata" };

export function recipientTimezone(hqCountry: string | null | undefined, userTimezone: string | null | undefined): string {
  const tz = (hqCountry && MARKET_TZ[hqCountry.toUpperCase()]) || userTimezone || "UTC";
  return isValidTimezone(tz) ? tz : "UTC";
}

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Local weekday (0 Sunday) and hour (0 to 23, fractional) of `at` in `tz`. */
export function localClock(at: Date, tz: string): { weekday: number; hour: number } {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "numeric", minute: "numeric", hourCycle: "h23" }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { weekday, hour: Number(get("hour")) + Number(get("minute")) / 60 };
}

export function inBusinessHours(at: Date, tz: string): boolean {
  const { weekday, hour } = localClock(at, tz);
  return weekday >= 1 && weekday <= 5 && hour >= BUSINESS_START_HOUR && hour < BUSINESS_END_HOUR;
}

/** Deterministic 0..JITTER_MAX_MIN minutes from the message id, so a retry keeps the same slot. */
export function jitterMinutes(messageId: string): number {
  let h = 0;
  for (const ch of messageId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % (JITTER_MAX_MIN + 1);
}

export type SendDecision = { send: true } | { send: false; reason: "paused" | "mailbox_not_connected" | "daily_cap" | "spacing" | "outside_hours" };

export function canSendNow(a: {
  now: Date;
  globalPause: boolean;
  mailboxStatus: string;
  cap: number;
  sentLast24h: number;
  lastSentAt: Date | null;
  messageId: string;
  recipientTz: string;
}): SendDecision {
  if (a.globalPause) return { send: false, reason: "paused" };
  if (a.mailboxStatus !== "connected") return { send: false, reason: "mailbox_not_connected" };
  if (a.sentLast24h >= a.cap) return { send: false, reason: "daily_cap" };
  if (a.lastSentAt && a.now.getTime() - a.lastSentAt.getTime() < (MIN_GAP_MIN + jitterMinutes(a.messageId)) * 60_000) return { send: false, reason: "spacing" };
  if (!inBusinessHours(a.now, a.recipientTz)) return { send: false, reason: "outside_hours" };
  return { send: true };
}
