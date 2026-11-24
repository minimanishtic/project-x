// Synthetic CV fixtures for tests. Fictional person; never real user data.
import { Document as DocxDocument, Packer, Paragraph } from "docx";
import { Document, Font, Page, Text, View, renderToBuffer } from "@react-pdf/renderer";
import { createElement as h } from "react";

export const SYNTHETIC_CV_LINES = [
  "Asha Rao",
  "Senior Product Manager, Bengaluru",
  "Experience",
  "Example Payments Pvt Ltd, Senior Product Manager, 2021-03 to present",
  "Led checkout redesign that lifted conversion by 18% across 2.4M monthly users.",
  "Built a merchant onboarding flow that cut time to first transaction from 9 days to 3 days.",
  "Managed a team of 6 product managers and 2 designers.",
  "Example Retail Tech, Product Manager, 2017-06 to 2021-02",
  "Launched a loyalty program that reached 400k members in 12 months.",
  "Reduced refund handling cost by 30% through self-serve returns.",
  "Education",
  "Example Institute of Management, MBA, 2017",
  "Skills: Product strategy, experimentation, SQL, onboarding, payments",
];

export async function syntheticPdf(lines: string[] = SYNTHETIC_CV_LINES): Promise<Uint8Array> {
  const doc = h(Document, null, h(Page, { size: "A4" }, ...lines.map((l, i) => h(Text, { key: i }, l))));
  return new Uint8Array(await renderToBuffer(doc as never));
}

/**
 * A CV laid out the way many real ones are (FB4, 2026-11-24): each job line has its dates at the right edge and its
 * title at the left, and the file draws the dates first; skills sit in two columns side by side. Fictional person.
 */
export const LAYOUT_CV = {
  name: "Rohan Mehta",
  jobs: [
    { dates: "Jun 2019 - Mar 2024", title: "Category Lead | Example Learning Pvt Ltd, Pune", bullets: ["Grew the exam category from 2 Cr to 14 Cr ARR with 40K+ paid learners."] },
    { dates: "Mar 2015 - Dec 2016", title: "Founding Engineer | Examplesoft, Pune", bullets: ["Bootstrapped an online store with 2 co-founders across design and support."] },
  ],
  skills: [
    ["Category management", "Pricing and packaging"],
    ["Stakeholder management", "Market research"],
  ],
};

export async function layoutPdf(): Promise<Uint8Array> {
  const row = { flexDirection: "row" as const };
  const doc = h(
    Document,
    null,
    h(
      Page,
      { size: "A4", style: { padding: 32, fontSize: 11 } },
      h(Text, { style: { fontSize: 18 } }, LAYOUT_CV.name),
      ...LAYOUT_CV.jobs.flatMap((job, i) => [
        // row-reverse: the dates come first in the file and sit at the right; the title is drawn after them, at the left.
        h(View, { key: `j${i}`, style: { flexDirection: "row-reverse" as const, justifyContent: "space-between" as const } }, h(Text, null, job.dates), h(Text, null, job.title)),
        ...job.bullets.map((b, k) => h(Text, { key: `b${i}-${k}` }, b)),
      ]),
      h(View, { style: row }, ...LAYOUT_CV.skills.map((col, c) => h(View, { key: `c${c}`, style: { width: 220 } }, ...col.map((sk, k) => h(Text, { key: k }, sk))))),
    ),
  );
  return new Uint8Array(await renderToBuffer(doc as never));
}

/** Turns off react-pdf's word hyphenation ("inter- views"), which a Word or Google Docs export would not add. */
export function noHyphenation(): void {
  Font.registerHyphenationCallback((word) => [word]);
}

export async function blankPdf(): Promise<Uint8Array> {
  return new Uint8Array(await renderToBuffer(h(Document, null, h(Page, { size: "A4" })) as never));
}

export async function syntheticDocx(lines: string[] = SYNTHETIC_CV_LINES): Promise<Uint8Array> {
  const doc = new DocxDocument({ sections: [{ children: lines.map((l) => new Paragraph(l)) }] });
  return new Uint8Array(await Packer.toBuffer(doc));
}
