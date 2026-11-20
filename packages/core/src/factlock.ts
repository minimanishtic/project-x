// CV fact-lock (SPEC 9.3, D27). A prompt is never the guardrail: this code rejects any tailored CV that adds or
// changes facts. Rules ported from gods-i:master_cv/bullet_pool.yaml:15-26 and gods-i:agents/cv_tailor.py:224-258.
import type { CanonicalCv, FactMap, TailoredCv } from "@app/schemas";
import { extractNumbers, normaliseText, sameNumbers } from "./facts";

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

const STOP = new Set(
  "a an and the of to in for on with by at from as into over across through via using our their its this that these those was were is are be been led drove built ran owned managed".split(
    " ",
  ),
);

function words(s: string): string[] {
  return normaliseText(s)
    .split(" ")
    .filter((w) => w.length > 2 && !/^\d/.test(w) && !STOP.has(w));
}

export function factLock(source: CanonicalCv, t: TailoredCv, opts: Partial<FactLockOptions> = {}): { errors: string[]; factMap: FactMap } {
  const o = { ...DEFAULT_FACTLOCK, ...opts };
  const errors: string[] = [];
  const factMap: FactMap = {};
  const allowed = new Set(o.allowedNewWords.flatMap((w) => words(w)));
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
      if (!sameNumbers(src.text, b.text)) {
        errors.push(
          `bullet ${ri}:${bi} numbers changed: source [${extractNumbers(src.text).join(", ")}] vs tailored [${extractNumbers(b.text).join(", ")}]`,
        );
      }
      const srcWords = new Set(words(src.text).concat(src.ats_keywords.flatMap(words)));
      const novel = words(b.text).filter((w) => !srcWords.has(w) && !allowed.has(w));
      if (novel.length > o.maxNovelWordsPerBullet) errors.push(`bullet ${ri}:${bi} adds new content: ${novel.slice(0, 6).join(", ")}`);
      // Named entities: any other employer named in a bullet is a moved fact.
      for (const other of source.facts.employers) {
        if (other !== sr.employer && normaliseText(b.text).includes(normaliseText(other))) {
          errors.push(`bullet ${ri}:${bi} names another employer (${other})`);
        }
      }
    });
  });

  // Every source employer named anywhere must be real; summary and headline numbers must exist in the source.
  // Read from the CV's text each time, not from the stored facts: the stored list may predate a change in how numbers are written.
  const sourceText = [source.headline ?? "", source.summary ?? "", ...source.roles.flatMap((r) => r.bullets.map((b) => b.text))].join("\n");
  const allowedNumbers = new Set([...extractNumbers(sourceText), String(source.years_experience), `${source.years_experience}year`]);
  for (const [label, text] of [["headline", t.headline], ["summary", t.summary]] as const) {
    const bad = extractNumbers(text).filter((n) => !allowedNumbers.has(n));
    if (bad.length) errors.push(`${label} has numbers not in the CV: ${bad.join(", ")}`);
  }
  if (t.summary.length > o.maxSummaryChars) errors.push(`summary is ${t.summary.length} characters; max ${o.maxSummaryChars}`);
  if (bulletChars > o.maxBulletChars) errors.push(`bullets total ${bulletChars} characters; max ${o.maxBulletChars} for one page`);

  const knownSkills = new Set(
    [...source.skills, ...source.roles.flatMap((r) => r.bullets.flatMap((b) => b.ats_keywords))].map((s) => normaliseText(s)),
  );
  const allowedSkills = new Set([...knownSkills, ...o.allowedNewWords.map(normaliseText)]);
  const inventedSkills = t.skills.filter((s) => !allowedSkills.has(normaliseText(s)));
  if (inventedSkills.length) errors.push(`skills not backed by the CV: ${inventedSkills.join(", ")}`);
  // A skill from the job description is allowed only when a CV bullet backs it.
  const unbacked = t.skills.filter((s) => !knownSkills.has(normaliseText(s)) && allowedSkills.has(normaliseText(s)));
  const backedByBullets = new Set(source.roles.flatMap((r) => r.bullets.flatMap((b) => words(b.text))));
  for (const s of unbacked) if (!words(s).every((w) => backedByBullets.has(w))) errors.push(`skill "${s}" is not backed by any CV bullet`);

  return { errors, factMap };
}
