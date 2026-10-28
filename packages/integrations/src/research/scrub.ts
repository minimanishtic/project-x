// Personal data of incidental people (D190, CLAUDE.md): reviewers, commenters, ad authors outside the target company.
// Keep what was said, when, the rating, the speaker's role and company size. Drop names, usernames, ids, avatars and
// profile URLs, including names inside free text. People at the target company are kept (people collector, RLS).

/** Removes Reddit and X handles, profile links and "Response from <Name>" signatures from free text. */
export function scrubText(text: string): string {
  return text
    .replace(/\bhttps?:\/\/(www\.)?(linkedin\.com\/in|reddit\.com\/(u|user)|x\.com|twitter\.com|facebook\.com)\/[^\s)\]]+/gi, "[link removed]")
    .replace(/(^|[\s(])\/?u\/[A-Za-z0-9_-]{2,}/g, "$1[user]")
    .replace(/(^|[\s(])@[A-Za-z0-9_]{2,15}\b/g, "$1[handle]")
    .replace(/\b(Response from|Reply from|Responded by|Thanks,|Best,|Regards,|Cheers,)\s+[A-Z][a-z]+(\s+[A-Z][a-z.]+){0,2}/g, "$1 [name]");
}

/** Keys that hold personal fields of incidental people in actor output. */
const PERSONAL_KEY = /(^|[._])(author|username|user_?name|reviewer_?name|reviewerName|name_?of_?reviewer|profile_?(url|uri|pic|picture|image)|avatar|user_?id|author_?id|commenter|fullname|full_name|first_?name|last_?name|member|thought_?leader|email|phone)($|[._])/i;

/** Drops personal keys anywhere in an actor item, keeping the rest. */
export function dropPersonalFields<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v) => dropPersonalFields(v)) as T;
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (PERSONAL_KEY.test(k)) continue;
      out[k] = dropPersonalFields(v);
    }
    return out as T;
  }
  return value;
}
