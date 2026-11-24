// Fact extraction used by CV parsing, the fact-lock and the number checks on briefs and messages (SPEC 9.3, D27).

// Units that are written more than one way. "2 million", "$2M" and "$2MM" are one quantity; "6 months" and "6mo" too.
// First built from gods-i:agents/cv_tailor.py:224 (_METRIC_RE); rewritten for audit A1, which found that the old
// pattern skipped any digits followed by a suffix it did not list ("$2MM in 6mo" had no numbers at all).
const UNIT: Record<string, string> = {
  "%": "%", percent: "%", pct: "%",
  k: "k", thousand: "k",
  m: "m", mm: "m", mn: "m", million: "m",
  b: "b", bn: "b", billion: "b",
  tn: "t", trillion: "t",
  cr: "cr", crore: "cr", crores: "cr", lakh: "lakh", lakhs: "lakh", lac: "lakh", l: "l",
  x: "x", "×": "x",
  day: "day", days: "day", week: "week", weeks: "week", wk: "week", wks: "week",
  month: "month", months: "month", mo: "month", mos: "month",
  quarter: "quarter", quarters: "quarter", qtr: "quarter", qtrs: "quarter",
  year: "year", years: "year", yr: "year", yrs: "year",
  hour: "hour", hours: "hour", hr: "hour", hrs: "hour",
  fte: "fte", ftes: "fte", seat: "seat", seats: "seat",
};

// A run of digits that does not sit inside a word or a version number: thousands separators (1,200 and 1,20,000),
// one decimal part, then either letters attached to it (2MM, 6mo, 5th) or one separator and a whole word (12 months).
const NUMBER_RE = /(?<![A-Za-z0-9])(?<![A-Za-z0-9]\.)(\d+(?:(?:,\d{2})*,\d{3}(?!\d))?(?:\.\d+)?)(?:([A-Za-z%×]+)|[ \u00a0-]?(%|×|[A-Za-z]+)(?![A-Za-z0-9]))?/g;

/**
 * Every number in the text, in order, each written one way: "1,200 seats" -> "1200seat", "40 %" -> "40%",
 * "$2MM" -> "2m", "6mo" -> "6month". No run of digits is skipped. Letters attached to a number that are not a known
 * unit stay as written ("5th", "3d"). Codes that only contain a digit (B2B, Q3) are not numbers: see digitCodes.
 */
export function extractNumbers(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(NUMBER_RE)) {
    const value = m[1]!.replace(/,/g, "");
    const attached = m[2]?.toLowerCase();
    const spaced = m[3]?.toLowerCase();
    // An attached suffix is part of the number whatever it is; a separate word only when it is a known unit.
    const unit = attached !== undefined ? (UNIT[attached] ?? attached) : spaced !== undefined ? (UNIT[spaced] ?? "") : "";
    out.push(`${value}${unit}`);
  }
  return out;
}

export function normaliseNumber(token: string): string {
  return token.replace(/,/g, "").replace(/\s+/g, "").replace(/[.]$/, "").toLowerCase();
}

/** Multiset equality of numeric tokens (Gods-i rule: numbers before and after rephrasing must be identical). */
export function sameNumbers(a: string, b: string): boolean {
  return sameMultiset(extractNumbers(a), extractNumbers(b));
}

export function sameMultiset(a: string[], b: string[]): boolean {
  const x = [...a].sort();
  const y = [...b].sort();
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

// Numbers written as words. "one" is left out: it is mostly not a count ("one of the largest").
const NUMBER_WORDS = new Set(
  "two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty forty fifty sixty seventy eighty ninety hundred thousand million billion trillion dozen half twice double triple quadruple".split(" "),
);
const NUMBER_WORD_FORMS: Record<string, string> = { doubled: "double", doubling: "double", tripled: "triple", tripling: "triple", quadrupled: "quadruple", halved: "half" };

/** Numbers written as words, in order, singular: "hundreds" -> "hundred", "doubled" -> "double". */
export function numberWords(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.toLowerCase().match(/[a-z]+/g) ?? []) {
    const w = NUMBER_WORD_FORMS[raw] ?? (NUMBER_WORDS.has(raw) ? raw : raw.endsWith("s") && NUMBER_WORDS.has(raw.slice(0, -1)) ? raw.slice(0, -1) : null);
    if (w) out.push(w);
  }
  return out;
}

/** Codes that carry a digit but are not numbers: "B2B", "Q3", "H1", "GA4". Lower case, in order. */
export function digitCodes(text: string): string[] {
  return (text.match(/(?<![A-Za-z0-9])[A-Za-z]+\d[A-Za-z0-9]*/g) ?? []).map((c) => c.toLowerCase());
}

/**
 * The words of a text for comparing wording: lower case, punctuation dropped. A full stop or an apostrophe stays only
 * inside a word ("2.7%", "fy'25", "acme.io"), never at its edge, so a quoted phrase or the last word of a sentence is
 * the same word as the bare one (FB4, 2026-11-24: a real CV failed on a phrase in curly quotation marks and on a
 * year written FY’23 before a full stop).
 */
export function matchWords(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[^a-z0-9%$.']+/g, " ")
    .split(" ")
    .map((w) => w.replace(/^[.']+|[.']+$/g, ""))
    .filter(Boolean);
}

export function normaliseText(s: string): string {
  return matchWords(s).join(" ");
}

/**
 * The words a source text offers. Besides its own words: the two halves of a word a PDF layout glued to a number
 * ("2017Founding", "Team2016"), and the whole of a word broken over two lines with a hyphen ("stake-" / "holder").
 * Only the source side gets these extras; a short code such as "FY24" or "5th" is never split.
 */
function sourceWords(source: string): Set<string> {
  const words = new Set(matchWords(source));
  for (const w of [...words]) {
    const glued = /^(\d[\d.,]*)([a-z][a-z']{2,})$/.exec(w) ?? /^([a-z][a-z']{2,})(\d[\d.,%]*)$/.exec(w);
    if (glued) words.add(glued[1]!).add(glued[2]!);
  }
  for (const m of source.toLowerCase().matchAll(/([a-z]+)-[ \t]*\n[ \t]*([a-z]+)/g)) words.add(`${m[1]}${m[2]}`);
  return words;
}

/** Share of the candidate's word tokens that appear in the source (bag of words). */
export function tokenCoverage(candidate: string, source: string): number {
  const src = sourceWords(source);
  const words = matchWords(candidate).filter((w) => w.length > 2);
  if (words.length === 0) return 1;
  return words.filter((w) => src.has(w)).length / words.length;
}
