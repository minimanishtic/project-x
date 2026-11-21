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

/** A LinkedIn account type, as the user tells us (D237). It decides whether an invitation carries a note by default. */
export type LinkedInPlan = "free" | "premium";

/**
 * Whether an invitation goes out with its note (D237). The user's own choice for that invitation wins. Without one, a
 * Premium account sends the note; a free account does not, because it can add a note to only a few invitations a month;
 * an account we have not asked about is treated as free.
 */
export function noteIncluded(withNote: boolean | null | undefined, plan: LinkedInPlan | null | undefined): boolean {
  return withNote ?? plan === "premium";
}

/**
 * The wording of the note on an invitation (D237). It is fixed text kept in the engine and filled in by code: no model
 * writes it, so it cannot make a claim about the company. Placeholders: {first_name}, {sender}, {role}, {field},
 * {company}.
 */
export interface NoteWording {
  /** What the sender's field is called, for example "product marketing". */
  field: string;
  /** Used for {role} when the CV's latest title cannot be used, for example "product marketer". */
  role_fallback: string;
  variants: string[];
  /** For recruiters, who do not share the sender's field. Absent: the general wording is used. */
  recruiter_variants?: string[] | undefined;
}

/** For an engine that brings no wording of its own: it names no field and no role. */
export const LINKEDIN_DEFAULT_NOTE: NoteWording = {
  field: "",
  role_fallback: "",
  variants: ["Hi {first_name}, {sender} here. I follow what {company} is building and would like to have you in my network."],
};

/** A job title that can be dropped into a sentence as it stands: short, letters only, no pipes, brackets or numbers. */
function plainTitle(title: string | null | undefined): string | null {
  const t = (title ?? "").trim().replace(/\s+/g, " ");
  return t.length >= 3 && t.length <= 48 && /^[A-Za-z][A-Za-z .,&'/-]*$/.test(t) ? t : null;
}
const withArticle = (role: string) => (role ? `${/^[aeiou]/i.test(role) ? "an" : "a"} ${role}` : "");

function seedIndex(seed: string, n: number): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return (h >>> 0) % n;
}

/**
 * The note for one invitation. The wording is chosen by `seed` (the same person always gets the same one, and people
 * are spread across the wordings), filled with the fields, and kept within `max` characters: a wording that runs long
 * is tried with the plain role, then the next wording, then a short form.
 */
export function connectionNote(
  wording: NoteWording,
  p: { firstName: string; sender: string; title: string | null; company: string; audience: "lead" | "recruiter"; seed: string },
  max: number = LINKEDIN_NOTE_MAX_CHARS.free,
): string {
  const variants = p.audience === "recruiter" && wording.recruiter_variants?.length ? wording.recruiter_variants : wording.variants;
  const roles = [...new Set([plainTitle(p.title), wording.role_fallback].filter((r): r is string => r !== null))];
  const fill = (text: string, role: string) =>
    text
      .replaceAll("{first_name}", p.firstName.trim())
      .replaceAll("{sender}", p.sender.trim())
      .replaceAll("{role}", withArticle(role))
      .replaceAll("{field}", wording.field)
      .replaceAll("{company}", p.company.trim())
      .replace(/\s+/g, " ")
      .trim();
  const start = variants.length ? seedIndex(p.seed, variants.length) : 0;
  for (let i = 0; i < variants.length; i++) {
    const text = variants[(start + i) % variants.length]!;
    for (const role of roles) {
      const note = fill(text, role);
      if ([...note].length <= max) return note;
    }
  }
  const short = `${p.sender.trim()} here. I would like to have you in my network.`;
  return [...short].slice(0, max).join("");
}

/** Seniority order read from a title or LinkedIn headline (code). Lower is more senior. */
export function seniorityRank(title: string | null): number {
  const t = (title ?? "").toLowerCase();
  if (/\b(cmo|chief marketing|founder|ceo|president)\b/.test(t)) return 0;
  if (/\b(svp|evp|vp|vice president)\b/.test(t)) return 1;
  if (/\bhead of\b/.test(t)) return 2;
  if (/\b(senior director|director)\b/.test(t)) return 3;
  if (/\b(group|principal|lead)\b/.test(t)) return 4;
  if (/\b(senior|sr\.?)\b/.test(t)) return 5;
  return 6;
}
