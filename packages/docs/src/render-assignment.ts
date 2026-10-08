// Assignment PDF (SPEC 14), with cited sources. react-pdf, no headless browser (D8).
// one_page: one page from the fixed slots. kb_brief (D113): the brief's markdown (headings, paragraphs, the hypotheses
// table); react-pdf wraps onto more pages when the content is longer than one page.
// Docs: https://react-pdf.org/ (renderToBuffer, Document, Page, Text, View, StyleSheet; https://react-pdf.org/advanced#page-wrapping)
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { createElement as h, type ReactElement } from "react";
import { AssignmentBody, type AssignmentBodyInput } from "@app/schemas";

const s = StyleSheet.create({
  page: { padding: 40, fontSize: 10, fontFamily: "Helvetica", lineHeight: 1.4 },
  title: { fontSize: 16, marginBottom: 4, fontFamily: "Helvetica-Bold" },
  meta: { fontSize: 9, color: "#555", marginBottom: 12 },
  h2: { fontSize: 11, fontFamily: "Helvetica-Bold", marginTop: 10, marginBottom: 3 },
  move: { marginBottom: 2 },
  para: { marginBottom: 3 },
  row: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: "#999" },
  cell: { flex: 1, padding: 3, fontSize: 8.5 },
  headCell: { flex: 1, padding: 3, fontSize: 8.5, fontFamily: "Helvetica-Bold" },
  sources: { marginTop: 12, fontSize: 7.5, color: "#555" },
});

export async function renderAssignmentPdf(raw: AssignmentBodyInput, meta: { candidateName: string; companyName: string }): Promise<Uint8Array> {
  const body = AssignmentBody.parse(raw);
  const sources = h(
    View,
    { style: s.sources, key: "sources" },
    h(Text, null, "Sources"),
    ...body.citations.map((c) => h(Text, { key: c.claim_id }, `[${c.claim_id}] ${c.source_url} (${c.observed_at})`)),
  );
  const content = body.layout === "kb_brief" ? briefContent(body.markdown, meta) : onePageContent(body.slots, meta);
  const title = body.layout === "kb_brief" ? (body.slots.headline ?? "") : (body.slots.title ?? "");
  const doc = h(Document, { title, author: meta.candidateName }, h(Page, { size: "A4", style: s.page }, ...content, sources));
  return new Uint8Array(await renderToBuffer(doc as never));
}

function onePageContent(sl: Record<string, string>, meta: { candidateName: string; companyName: string }): ReactElement[] {
  const section = (title: string, text: string) => [h(Text, { style: s.h2, key: `${title}-h` }, title), h(Text, { key: `${title}-t` }, text)];
  return [
    h(Text, { style: s.title, key: "title" }, sl.title ?? ""),
    h(Text, { style: s.meta, key: "meta" }, `${meta.candidateName} for ${meta.companyName}`),
    ...section("The problem", sl.problem_statement ?? ""),
    ...section("Why it matters", sl.why_it_matters ?? ""),
    h(Text, { style: s.h2, key: "moves-h" }, "Three moves, in order"),
    h(View, { key: "moves" }, ...[sl.move_1, sl.move_2, sl.move_3].map((m, i) => h(Text, { style: s.move, key: i }, `${i + 1}. ${m ?? ""}`))),
    ...section("Where I have done this before", sl.matching_win ?? ""),
    ...section("A question for you", sl.opening_question ?? ""),
  ];
}

/** Minimal markdown for the brief templates: #, ##, pipe tables and paragraphs. */
export function briefContent(markdown: string, meta: { candidateName: string; companyName: string }): ReactElement[] {
  const out: ReactElement[] = [];
  const lines = markdown.split("\n");
  let k = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!.trimEnd();
    if (!line.trim()) continue;
    if (line.startsWith("# ")) {
      out.push(h(Text, { style: s.title, key: k++ }, line.slice(2)));
      if (out.length === 1) out.push(h(Text, { style: s.meta, key: k++ }, `${meta.candidateName} for ${meta.companyName}`));
    } else if (line.startsWith("## ")) {
      out.push(h(Text, { style: s.h2, key: k++, minPresenceAhead: 30 }, line.slice(3)));
    } else if (line.startsWith("|")) {
      const rows: string[][] = [];
      for (; i < lines.length && lines[i]!.trim().startsWith("|"); i++) {
        const cells = lines[i]!.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
        if (!cells.every((c) => /^:?-+:?$/.test(c))) rows.push(cells);
      }
      i--;
      out.push(
        h(View, { key: k++ }, ...rows.map((r, ri) => h(View, { style: s.row, key: ri, wrap: false }, ...r.map((c, ci) => h(Text, { style: ri === 0 ? s.headCell : s.cell, key: ci }, c))))),
      );
    } else {
      out.push(h(Text, { style: s.para, key: k++ }, line));
    }
  }
  return out;
}
