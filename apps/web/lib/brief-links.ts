// Which web addresses on the public brief page (/b/<token>) are clickable (audit A7).
// Code writes the sources list as "Sources: [c1] https://... (date); [c2] https://... (date)" from the cited claims
// (packages/agents/src/a8-assignment-writer.ts, fill()). Only those addresses become links. An address anywhere else
// in the brief stays plain text, so a link planted in a page the research read cannot become a link sent to a company.

export type LinkPart = string | { href: string };

const SOURCES_LINE = /^Sources:\s*\[c\d+\]\s+https?:\/\//;
const SOURCE_URL = /(?<=\[c\d+\] )(https?:\/\/[^\s);]+)/;

export function sourceLinks(text: string): LinkPart[] {
  if (!SOURCES_LINE.test(text)) return [text];
  return text.split(SOURCE_URL).map((part, i) => (i % 2 === 1 ? { href: part } : part)).filter((p) => p !== "");
}
