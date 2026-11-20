// Quotation handling shared by the evidence reader's claim check and the brief writer's quote check (audit A2).
// A passage in quotation marks is a promise that the source said those words; both checks hold the promise in code.

/** Words only, lower case: for comparing a quote with its source whatever the punctuation or quote style. */
export function wordsOnly(t: string): string {
  return t.toLowerCase().replace(/[^\p{L}\p{N}%$]+/gu, " ").trim();
}

// Double quotes, straight or curly; single quotes, straight or curly, that are not apostrophes: the opening mark does
// not follow a letter or digit and the closing mark is not followed by one ("the reviewer's team doesn't" has none).
const DOUBLE = /[“"]([^“”"]+)[”"]/g;
const SINGLE = /(?<![\p{L}\p{N}])[‘']((?:[^‘’']|[’'](?=\p{L}))+)[’'](?![\p{L}\p{N}])/gu;

/** Every passage in quotation marks, double or single, as written (marks removed). */
export function quotedPassages(text: string): string[] {
  return [...text.matchAll(DOUBLE), ...text.matchAll(SINGLE)].map((m) => m[1]!.trim()).filter(Boolean);
}

/** The parts of a quote that must each be in the source: a cut marked "...", "…" or "[...]" splits it. */
export function quoteParts(quote: string): string[] {
  return quote.split(/…|\.{3}|\[[^\]]*\]/).map(wordsOnly).filter((p) => p.length >= 3);
}
