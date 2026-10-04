// Assignment PDF (SPEC 14): one page, with cited sources. react-pdf, no headless browser (D8).
// Docs: https://react-pdf.org/ (renderToBuffer, Document, Page, Text, View, StyleSheet)
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { createElement as h } from "react";
import type { AssignmentBody } from "@app/schemas";

const s = StyleSheet.create({
  page: { padding: 40, fontSize: 10, fontFamily: "Helvetica", lineHeight: 1.4 },
  title: { fontSize: 16, marginBottom: 4, fontFamily: "Helvetica-Bold" },
  meta: { fontSize: 9, color: "#555", marginBottom: 12 },
  h2: { fontSize: 11, fontFamily: "Helvetica-Bold", marginTop: 10, marginBottom: 3 },
  move: { marginBottom: 2 },
  sources: { marginTop: 12, fontSize: 7.5, color: "#555" },
});

export async function renderAssignmentPdf(body: AssignmentBody, meta: { candidateName: string; companyName: string }): Promise<Uint8Array> {
  const sl = body.slots;
  const section = (title: string, text: string) => [h(Text, { style: s.h2, key: `${title}-h` }, title), h(Text, { key: `${title}-t` }, text)];
  const doc = h(
    Document,
    { title: sl.title, author: meta.candidateName },
    h(
      Page,
      { size: "A4", style: s.page },
      h(Text, { style: s.title }, sl.title),
      h(Text, { style: s.meta }, `${meta.candidateName} for ${meta.companyName}`),
      ...section("The problem", sl.problem_statement),
      ...section("Why it matters", sl.why_it_matters),
      h(Text, { style: s.h2 }, "Three moves, in order"),
      h(View, null, ...[sl.move_1, sl.move_2, sl.move_3].map((m, i) => h(Text, { style: s.move, key: i }, `${i + 1}. ${m}`))),
      ...section("Where I have done this before", sl.matching_win),
      ...section("A question for you", sl.opening_question),
      h(
        View,
        { style: s.sources },
        h(Text, null, "Sources"),
        ...body.citations.map((c) => h(Text, { key: c.claim_id }, `[${c.claim_id}] ${c.source_url} (${c.observed_at})`)),
      ),
    ),
  );
  return new Uint8Array(await renderToBuffer(doc as never));
}
