import { CanonicalCv } from "@app/schemas";
import { extractNumbers, normaliseNumber } from "./facts";

const unique = <T,>(xs: T[]) => [...new Set(xs)];

/** Recomputes metrics and facts from the bullets (keeps ids). Used after parsing and after user edits. */
export function withFacts(cv: CanonicalCv): CanonicalCv {
  const roles = cv.roles.map((r) => ({ ...r, bullets: r.bullets.map((b) => ({ ...b, metrics: extractNumbers(b.text) })) }));
  return CanonicalCv.parse({
    ...cv,
    roles,
    facts: {
      employers: unique(roles.map((r) => r.employer)),
      titles: unique(roles.map((r) => r.title)),
      dates: unique(roles.flatMap((r) => [r.start, r.end]).filter((d): d is string => !!d)),
      numbers: unique(roles.flatMap((r) => r.bullets.flatMap((b) => b.metrics)).map(normaliseNumber)),
    },
  });
}
