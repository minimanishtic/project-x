// Fact extraction used by CV parsing and the fact-lock (SPEC 9.3, D27).

// ported from gods-i:agents/cv_tailor.py:224 (_METRIC_RE): numeric tokens with optional units.
const METRIC_RE = /\b\d[\d,.]*\s*(?:%|x|×|cr|lakh|L|k|K|M|B|bn|mn|days?|weeks?|months?|years?|FTE|seats?|hours?)?(?![\w])/gi;

/** Numeric tokens (with units), normalised: "1,200 users" -> "1200", "40 %" -> "40%". */
export function extractNumbers(text: string): string[] {
  return (text.match(METRIC_RE) ?? []).map(normaliseNumber).filter((t) => t.length > 0);
}

export function normaliseNumber(token: string): string {
  return token.replace(/,/g, "").replace(/\s+/g, "").replace(/[.]$/, "").toLowerCase();
}

/** Multiset equality of numeric tokens (Gods-i rule: numbers before and after rephrasing must be identical). */
export function sameNumbers(a: string, b: string): boolean {
  const x = extractNumbers(a).sort();
  const y = extractNumbers(b).sort();
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

export function normaliseText(s: string): string {
  return s.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^a-z0-9%$.'"]+/g, " ").trim();
}

/** Share of the candidate's word tokens that appear in the source (bag of words). */
export function tokenCoverage(candidate: string, source: string): number {
  const src = new Set(normaliseText(source).split(" "));
  const words = normaliseText(candidate).split(" ").filter((w) => w.length > 2);
  if (words.length === 0) return 1;
  return words.filter((w) => src.has(w)).length / words.length;
}
