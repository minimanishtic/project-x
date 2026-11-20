// CV fact-lock (SPEC 9.3, D27). A prompt is never the guardrail: this code rejects any tailored CV that adds or
// changes facts. Rules ported from gods-i:master_cv/bullet_pool.yaml:15-26 and gods-i:agents/cv_tailor.py:224-258.
// Tightened after the 2026-11-20 audit (A1): the headline and summary are held to the CV's own words and titles; no
// figure is skipped; numbers written as words, currencies and codes are compared; a bullet cannot gain an ownership
// verb or lose the word that says the work was shared. revertToSource puts the CV's own text back where a check fails.
import type { CanonicalCv, FactMap, TailoredCv } from "@app/schemas";
import { digitCodes, extractNumbers, numberWords, sameMultiset } from "./facts";

export interface FactLockOptions {
  /** Words the tailored text may add (job-description keywords and their expansions). */
  allowedNewWords: string[];
  /** Max new content words per bullet beyond the source and allowed words. */
  maxNovelWordsPerBullet: number;
  /** Code-enforced length budget (gods-i: the length budget beats relevance). */
  maxBulletChars: number;
  maxSummaryChars: number;
}

export const DEFAULT_FACTLOCK: FactLockOptions = {
  allowedNewWords: [],
  maxNovelWordsPerBullet: 3,
  maxBulletChars: 3200,
  maxSummaryChars: 450,
};

// Words that carry no fact. Verbs that claim ownership (led, drove, built, ran, owned, managed) are not here: they were
// ignored before the audit, so "Supported" could become "Led".
const STOP = new Set(
  "a an and the of to in for on with by at from as into over across through via using our their its this that these those was were is are be been or but not no i my me we us it he she they you your who whom whose which what when where why how than then so such if up out off about after before between during per both each all any more most less very also too can has have had do does did will would should could may might must".split(
    " ",
  ),
);

// Filler a headline or summary may use although the CV does not: none of these words states a fact.
const GENERIC = new Set(
  "experience experienced year years background professional track record proven focus focused focusing specialising specializing specialised specialized specialist expertise skilled strong deep broad spanning including bringing brings bring career work working worked role roles level cross functional results outcomes driven oriented hands seasoned accomplished dedicated versatile leader leaders plus now currently".split(
    " ",
  ),
);

// Levels of seniority. In a headline or summary each must come from one of the CV's own titles (or the CV's own
// headline or summary); appearing in a bullet ("reported to the Director") is not enough.
const LEVELS = new Set("vp svp evp avp vice president director head chief ceo cmo cto cpo coo cfo cro cso principal founder cofounder senior sr manager gm".split(" "));

// Verbs that claim the work was the candidate's own to lead. A tailored bullet may use one only when its source
// bullet has one of the same family.
const OWNERSHIP: Record<string, string> = {
  led: "lead", leading: "lead", spearheaded: "lead", headed: "lead",
  drove: "drive",
  built: "build",
  ran: "run",
  owned: "own", owner: "own", owning: "own",
  managed: "manage", managing: "manage",
  directed: "direct", oversaw: "oversee", founded: "found", cofounded: "found",
  pioneered: "pioneer", architected: "architect", orchestrated: "orchestrate", championed: "champion",
};
// Present-tense forms count only as the first word of a bullet ("Lead a team of 6"); elsewhere they are mostly not
// claims ("lead generation", "to drive adoption").
const OWNERSHIP_FIRST: Record<string, string> = { lead: "lead", drive: "drive", build: "build", run: "run", own: "own", manage: "manage", direct: "direct", oversee: "oversee" };

// Words that say the work was shared or assisted. If the source bullet has one, the tailored bullet must keep one.
const QUALIFIER = /\b(?:supported|supporting|assisted|assisting|helped|helping|contributed|contributing|participated|participating|co-?(?:led|lead|founded|owned|managed|authored|created|built|developed|designed|chaired|hosted)|member of|part of)\b/i;

const CURRENCY = /[$€£₹¥]/g;

/** Lower-case word tokens: letters and digits, with & + # kept ("p&l", "c++", "c#"). */
function tokens(s: string): string[] {
  return s.toLowerCase().match(/[a-z0-9&+#]+/g) ?? [];
}

/** Light stem so "launched", "launching" and "launches" are one word. Not a linguistic stemmer; errs towards no match. */
function stem(w: string): string {
  let s = w;
  if (s.length > 4 && s.endsWith("ies")) s = `${s.slice(0, -3)}y`;
  else if (s.length > 5 && s.endsWith("ing")) s = s.slice(0, -3);
  else if (s.length > 4 && s.endsWith("ed")) s = s.slice(0, -2);
  else if (s.length > 4 && s.endsWith("es")) s = s.slice(0, -2);
  else if (s.length > 3 && s.endsWith("s") && !/(ss|us|is)$/.test(s)) s = s.slice(0, -1);
  if (s !== w && /([bgmnprt])\1$/.test(s)) s = s.slice(0, -1);
  if (s.length > 4 && s.endsWith("e")) s = s.slice(0, -1);
  return s;
}

/** Content words as stems: no stop words, nothing that starts with a digit (numbers have their own checks). */
function words(s: string, minLength = 3): string[] {
  return tokens(s)
    .filter((w) => w.length >= minLength && !/^\d/.test(w) && !STOP.has(w))
    .map(stem);
}

function ownership(text: string): Map<string, string> {
  const found = new Map<string, string>();
  tokens(text).forEach((w, i) => {
    const family = OWNERSHIP[w] ?? (i === 0 ? OWNERSHIP_FIRST[w] : undefined);
    if (family && !found.has(family)) found.set(family, w);
  });
  return found;
}

type SourceRole = CanonicalCv["roles"][number];
type SourceBullet = SourceRole["bullets"][number];

/** Everything wrong with one tailored bullet against the one source bullet it cites. Empty when it is a clean rephrase. */
function bulletErrors(key: string, text: string, src: SourceBullet, role: SourceRole, source: CanonicalCv, allowed: Set<string>, allowedCodes: Set<string>, o: FactLockOptions): string[] {
  const errors: string[] = [];
  if (!sameMultiset(extractNumbers(src.text), extractNumbers(text))) {
    errors.push(`bullet ${key} numbers changed: source [${extractNumbers(src.text).join(", ")}] vs tailored [${extractNumbers(text).join(", ")}]`);
  }
  if (!sameMultiset(numberWords(src.text), numberWords(text))) {
    errors.push(`bullet ${key} numbers written as words changed: source [${numberWords(src.text).join(", ")}] vs tailored [${numberWords(text).join(", ")}]`);
  }
  if (!sameMultiset(src.text.match(CURRENCY) ?? [], text.match(CURRENCY) ?? [])) errors.push(`bullet ${key} currency changed: keep the source's currency signs`);
  const srcCodes = new Set([...digitCodes(src.text), ...src.ats_keywords.flatMap(digitCodes)]);
  const newCodes = digitCodes(text).filter((c) => !srcCodes.has(c) && !allowedCodes.has(c));
  if (newCodes.length) errors.push(`bullet ${key} adds a code the source bullet does not have: ${[...new Set(newCodes)].join(", ")}`);

  const srcOwn = ownership(src.text);
  const gained = [...ownership(text)].filter(([family]) => !srcOwn.has(family)).map(([, word]) => word);
  if (gained.length) errors.push(`bullet ${key} claims ownership the source bullet does not: ${gained.join(", ")}. Keep the source bullet's own verb`);
  const shared = QUALIFIER.exec(src.text);
  if (shared && !QUALIFIER.test(text)) errors.push(`bullet ${key} drops "${shared[0].toLowerCase()}": the source bullet says the work was shared or assisted, so the tailored bullet must say so too`);

  const srcWords = new Set(words(src.text).concat(src.ats_keywords.flatMap((k) => words(k))));
  const novel = words(text).filter((w) => !srcWords.has(w) && !allowed.has(w));
  if (novel.length > o.maxNovelWordsPerBullet) errors.push(`bullet ${key} adds new content: ${novel.slice(0, 6).join(", ")}`);
  // Named entities: any other employer named in a bullet is a moved fact.
  const flat = tokens(text).join(" ");
  for (const other of source.facts.employers) {
    if (other !== role.employer && flat.includes(tokens(other).join(" "))) errors.push(`bullet ${key} names another employer (${other})`);
  }
  return errors;
}

/** The CV's own vocabulary and titles, for the headline and summary checks. */
function sourceVocabulary(source: CanonicalCv) {
  const everything = [
    source.name, source.headline ?? "", source.summary ?? "", source.location ?? "",
    ...source.roles.flatMap((r) => [r.employer, r.title, r.location ?? "", ...r.bullets.flatMap((b) => [b.text, ...b.ats_keywords])]),
    ...source.education.flatMap((e) => [e.institution, e.qualification ?? ""]),
    ...source.skills, ...source.awards, ...source.industries,
  ].join("\n");
  const bulletText = [source.headline ?? "", source.summary ?? "", ...source.roles.flatMap((r) => r.bullets.map((b) => b.text))].join("\n");
  return {
    stems: new Set(words(everything, 2)),
    levels: new Set(tokens([source.headline ?? "", source.summary ?? "", ...source.roles.map((r) => r.title)].join("\n")).filter((w) => LEVELS.has(w))),
    // Read from the CV's text each time, not from the stored facts: the stored list may predate a change in how numbers are written.
    numbers: new Set([...extractNumbers(bulletText), String(source.years_experience), `${source.years_experience}year`]),
  };
}

/** Everything wrong with a tailored headline or summary: only the CV's words, titles and numbers, plus plain filler. */
function textErrors(label: "headline" | "summary", text: string, vocab: ReturnType<typeof sourceVocabulary>): string[] {
  const errors: string[] = [];
  const content = tokens(text).filter((w) => w.length >= 2 && !/^\d/.test(w) && !STOP.has(w) && !GENERIC.has(w));
  const unknown = [...new Set(content.filter((w) => !vocab.stems.has(stem(w))))];
  if (unknown.length) errors.push(`${label} uses words that are not in the CV: ${unknown.join(", ")}`);
  const levels = [...new Set(content.filter((w) => LEVELS.has(w) && vocab.stems.has(stem(w)) && !vocab.levels.has(w)))];
  if (levels.length) errors.push(`${label} claims a level that none of the CV's titles has: ${levels.join(", ")}`);
  const bad = extractNumbers(text).filter((n) => !vocab.numbers.has(n));
  if (bad.length) errors.push(`${label} has numbers not in the CV: ${bad.join(", ")}`);
  return errors;
}

function skillSets(source: CanonicalCv, o: FactLockOptions) {
  const norm = (s: string) => tokens(s).join(" ");
  const known = new Set([...source.skills, ...source.roles.flatMap((r) => r.bullets.flatMap((b) => b.ats_keywords))].map(norm));
  const allowed = new Set([...known, ...o.allowedNewWords.map(norm)]);
  const backedByBullets = new Set(source.roles.flatMap((r) => r.bullets.flatMap((b) => words(b.text))));
  /** A skill from the job description is allowed only when a CV bullet backs it. */
  const backed = (s: string) => known.has(norm(s)) || (allowed.has(norm(s)) && words(s).every((w) => backedByBullets.has(w)));
  return { norm, known, allowed, backed };
}

export function factLock(source: CanonicalCv, t: TailoredCv, opts: Partial<FactLockOptions> = {}): { errors: string[]; factMap: FactMap } {
  const o = { ...DEFAULT_FACTLOCK, ...opts };
  const errors: string[] = [];
  const factMap: FactMap = {};
  const allowed = new Set(o.allowedNewWords.flatMap((w) => words(w)));
  const allowedCodes = new Set(o.allowedNewWords.flatMap(digitCodes));
  const roles = new Map(source.roles.map((r) => [r.id, r]));
  const usedBullets = new Set<string>();
  let bulletChars = 0;

  t.roles.forEach((tr, ri) => {
    const sr = roles.get(tr.source_role_id);
    if (!sr) {
      errors.push(`role "${tr.employer}" (${tr.source_role_id}) is not in the source CV`);
      return;
    }
    if (tr.employer !== sr.employer) errors.push(`employer changed: "${sr.employer}" became "${tr.employer}"`);
    if (tr.title !== sr.title) errors.push(`title changed at ${sr.employer}: "${sr.title}" became "${tr.title}"`);
    if ((tr.start ?? null) !== (sr.start ?? null) || (tr.end ?? null) !== (sr.end ?? null)) {
      errors.push(`dates changed at ${sr.employer}: ${sr.start}-${sr.end} became ${tr.start}-${tr.end}`);
    }
    const srcBullets = new Map(sr.bullets.map((b) => [b.id, b]));
    tr.bullets.forEach((b, bi) => {
      bulletChars += b.text.length;
      factMap[`${ri}:${bi}`] = b.source_bullet_ids;
      if (b.source_bullet_ids.length !== 1) {
        errors.push(`bullet ${ri}:${bi} combines ${b.source_bullet_ids.length} source bullets; use exactly one`);
        return;
      }
      const id = b.source_bullet_ids[0]!;
      const src = srcBullets.get(id);
      if (!src) {
        errors.push(`bullet ${ri}:${bi} cites ${id}, which is not a bullet of this role`);
        return;
      }
      if (usedBullets.has(id)) errors.push(`source bullet ${id} used twice`);
      usedBullets.add(id);
      errors.push(...bulletErrors(`${ri}:${bi}`, b.text, src, sr, source, allowed, allowedCodes, o));
    });
  });

  const vocab = sourceVocabulary(source);
  errors.push(...textErrors("headline", t.headline, vocab), ...textErrors("summary", t.summary, vocab));
  if (t.summary.length > o.maxSummaryChars) errors.push(`summary is ${t.summary.length} characters; max ${o.maxSummaryChars}`);
  if (bulletChars > o.maxBulletChars) errors.push(`bullets total ${bulletChars} characters; max ${o.maxBulletChars} for one page`);

  const skills = skillSets(source, o);
  const inventedSkills = t.skills.filter((s) => !skills.allowed.has(skills.norm(s)));
  if (inventedSkills.length) errors.push(`skills not backed by the CV: ${inventedSkills.join(", ")}`);
  for (const s of t.skills) if (!skills.known.has(skills.norm(s)) && skills.allowed.has(skills.norm(s)) && !skills.backed(s)) errors.push(`skill "${s}" is not backed by any CV bullet`);

  return { errors, factMap };
}

/**
 * Code repair for a tailored CV that still fails the lock (audit A1). It only ever puts the CV's own text back or
 * takes something out, so the result cannot hold a fact the CV does not have:
 * employer, title and dates are copied from the CV's role; a bullet that fails is replaced by its source bullet's
 * wording; a headline or summary that fails is replaced by the CV's own (an empty summary when the CV has none);
 * roles, bullets and skills that the CV does not back are dropped. `notes` says what was put back.
 * The caller runs factLock on the result; what code cannot fix (for example the length budget) still fails there.
 */
export function revertToSource(source: CanonicalCv, t: TailoredCv, opts: Partial<FactLockOptions> = {}): { cv: TailoredCv; notes: string[] } {
  const o = { ...DEFAULT_FACTLOCK, ...opts };
  const notes: string[] = [];
  const allowed = new Set(o.allowedNewWords.flatMap((w) => words(w)));
  const allowedCodes = new Set(o.allowedNewWords.flatMap(digitCodes));
  const sourceRoles = new Map(source.roles.map((r) => [r.id, r]));
  const used = new Set<string>();
  const vocab = sourceVocabulary(source);

  let headline = t.headline;
  if (textErrors("headline", headline, vocab).length) {
    headline = source.headline ?? source.roles[0]!.title;
    notes.push("headline put back to the CV's own");
  }
  let summary = t.summary;
  if (textErrors("summary", summary, vocab).length || summary.length > o.maxSummaryChars) {
    const own = source.summary ?? "";
    summary = own.length <= o.maxSummaryChars ? own : "";
    notes.push("summary put back to the CV's own");
  }

  const roles: TailoredCv["roles"] = [];
  t.roles.forEach((tr, ri) => {
    const sr = sourceRoles.get(tr.source_role_id);
    if (!sr) {
      notes.push(`role "${tr.employer}" dropped: it is not in the CV`);
      return;
    }
    if (tr.employer !== sr.employer || tr.title !== sr.title || (tr.start ?? null) !== (sr.start ?? null) || (tr.end ?? null) !== (sr.end ?? null)) {
      notes.push(`employer, title and dates at ${sr.employer} copied from the CV`);
    }
    const srcBullets = new Map(sr.bullets.map((b) => [b.id, b]));
    const bullets: TailoredCv["roles"][number]["bullets"] = [];
    tr.bullets.forEach((b, bi) => {
      const id = b.source_bullet_ids.length === 1 ? b.source_bullet_ids[0]! : null;
      const src = id ? srcBullets.get(id) : undefined;
      if (!id || !src || used.has(id)) {
        notes.push(`bullet ${ri}:${bi} dropped: it does not point at one unused bullet of this role`);
        return;
      }
      used.add(id);
      if (bulletErrors(`${ri}:${bi}`, b.text, src, sr, source, allowed, allowedCodes, o).length) {
        notes.push(`bullet ${ri}:${bi} put back to the CV's own wording`);
        bullets.push({ text: src.text, source_bullet_ids: [id] });
      } else bullets.push(b);
    });
    roles.push({ source_role_id: sr.id, employer: sr.employer, title: sr.title, start: sr.start ?? null, end: sr.end ?? null, bullets });
  });

  const skillRules = skillSets(source, o);
  const skills = t.skills.filter((s) => skillRules.backed(s));
  if (skills.length !== t.skills.length) notes.push(`skills dropped: ${t.skills.filter((s) => !skillRules.backed(s)).join(", ")}`);

  return { cv: { headline, summary, roles, skills }, notes };
}
