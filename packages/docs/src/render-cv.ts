// CV rendering (SPEC 14, D8): one layout definition, two outputs (PDF via react-pdf, DOCX via docx).
// Single column, standard headings, no tables or images (ATS-safe; gods-i:master_cv/cv_master.md:91-171).
import { Document as DocxDocument, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { createElement as h } from "react";
import type { CanonicalCv, TailoredCv } from "@app/schemas";

export interface CvLayout {
  name: string;
  headline: string;
  contactLine: string;
  summary: string;
  experience: { heading: string; dates: string; bullets: string[] }[];
  education: string[];
  skills: string;
}

export function cvLayout(source: CanonicalCv, t: TailoredCv, contactLine: string): CvLayout {
  const fmt = (d: string | null) => (d === "present" ? "Present" : (d ?? ""));
  return {
    name: source.name,
    headline: t.headline,
    contactLine,
    summary: t.summary,
    experience: t.roles.map((r) => ({ heading: `${r.title}, ${r.employer}`, dates: `${fmt(r.start)} to ${fmt(r.end)}`, bullets: r.bullets.map((b) => b.text) })),
    education: source.education.map((e) => [e.qualification, e.institution, e.year].filter(Boolean).join(", ")),
    skills: t.skills.join(", "),
  };
}

const s = StyleSheet.create({
  page: { padding: 36, fontSize: 10, fontFamily: "Helvetica", lineHeight: 1.35 },
  name: { fontSize: 18, fontFamily: "Helvetica-Bold" },
  sub: { fontSize: 10, color: "#333", marginBottom: 8 },
  h: { fontSize: 11, fontFamily: "Helvetica-Bold", marginTop: 10, marginBottom: 3, textTransform: "uppercase" },
  role: { fontFamily: "Helvetica-Bold", marginTop: 4 },
  dates: { color: "#555", marginBottom: 2 },
  bullet: { marginLeft: 8 },
});

export async function renderCvPdf(l: CvLayout): Promise<Uint8Array> {
  const doc = h(
    Document,
    { title: `${l.name} CV`, author: l.name },
    h(
      Page,
      { size: "A4", style: s.page },
      h(Text, { style: s.name }, l.name),
      h(Text, { style: s.sub }, `${l.headline}\n${l.contactLine}`),
      h(Text, { style: s.h }, "Summary"),
      h(Text, null, l.summary),
      h(Text, { style: s.h }, "Experience"),
      ...l.experience.map((e, i) =>
        h(View, { key: `exp-${i}`, wrap: false }, h(Text, { style: s.role }, e.heading), h(Text, { style: s.dates }, e.dates), ...e.bullets.map((b, j) => h(Text, { key: j, style: s.bullet }, `• ${b}`))),
      ),
      h(Text, { style: s.h }, "Education"),
      ...l.education.map((e, i) => h(Text, { key: `edu-${i}` }, e)),
      h(Text, { style: s.h }, "Skills"),
      h(Text, null, l.skills),
    ),
  );
  return new Uint8Array(await renderToBuffer(doc as never));
}

export async function renderCvDocx(l: CvLayout): Promise<Uint8Array> {
  const children: Paragraph[] = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: l.name, bold: true })] }),
    new Paragraph(l.headline),
    new Paragraph(l.contactLine),
    new Paragraph({ heading: HeadingLevel.HEADING_1, text: "Summary" }),
    new Paragraph(l.summary),
    new Paragraph({ heading: HeadingLevel.HEADING_1, text: "Experience" }),
    ...l.experience.flatMap((e) => [
      new Paragraph({ children: [new TextRun({ text: e.heading, bold: true })] }),
      new Paragraph(e.dates),
      ...e.bullets.map((b) => new Paragraph({ text: b, bullet: { level: 0 } })),
    ]),
    new Paragraph({ heading: HeadingLevel.HEADING_1, text: "Education" }),
    ...l.education.map((e) => new Paragraph(e)),
    new Paragraph({ heading: HeadingLevel.HEADING_1, text: "Skills" }),
    new Paragraph(l.skills),
  ];
  return new Uint8Array(await Packer.toBuffer(new DocxDocument({ sections: [{ children }] })));
}
