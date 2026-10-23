// Synthetic CV fixtures for tests. Fictional person; never real user data.
import { Document as DocxDocument, Packer, Paragraph } from "docx";
import { Document, Font, Page, Text, renderToBuffer } from "@react-pdf/renderer";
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
