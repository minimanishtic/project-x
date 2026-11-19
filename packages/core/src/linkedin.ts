// LinkedIn profile links (D211). People found on LinkedIn have no email, so the profile is their identity for the
// contacts cache, collision control and the do-not-contact list.

/** One key per profile whatever form the link takes: host variants, case, trailing parts and tracking queries. */
export function profileRef(url: string): string {
  const u = url.trim();
  const slug = /linkedin\.com\/in\/([^/?#]+)/i.exec(u)?.[1];
  if (slug) return `linkedin.com/in/${slug.toLowerCase()}`;
  return u.replace(/[?#].*$/, "").replace(/\/+$/, "").toLowerCase();
}
