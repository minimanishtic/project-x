// LinkedIn profile links (D211). People found on LinkedIn have no email, so the profile is their identity for the
// contacts cache, collision control and the do-not-contact list.

/** One key per profile whatever form the link takes: host variants, case, trailing parts and tracking queries. */
export function profileRef(url: string): string {
  const u = url.trim();
  const slug = /linkedin\.com\/in\/([^/?#]+)/i.exec(u)?.[1];
  if (slug) return `linkedin.com/in/${slug.toLowerCase()}`;
  return u.replace(/[?#].*$/, "").replace(/\/+$/, "").toLowerCase();
}

/**
 * LinkedIn's limit for the note on an invitation to connect: 200 characters on a free account, 300 on Premium (vendor
 * help pages read 2026-11-20; LinkedIn's own help page not verified). Drafts are written to the free limit; a user's
 * own edit may use the larger one.
 */
export const LINKEDIN_NOTE_MAX_CHARS = { free: 200, premium: 300 } as const;
