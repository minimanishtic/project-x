// Renders a text CV (one line per line) to a PDF, the way a user would upload it (C9).
//   pnpm cv:pdf fixtures/cv/pmm-senior.txt   -> fixtures/cv/pmm-senior.pdf
import { readFileSync, writeFileSync } from "node:fs";
import { noHyphenation, syntheticPdf } from "../packages/docs/test/fixtures";

async function main() {
  const src = process.argv[2];
  if (!src?.endsWith(".txt")) throw new Error("usage: pnpm cv:pdf <cv.txt>");
  const lines = readFileSync(src, "utf8").split("\n").map((l) => l.trim()).filter(Boolean);
  noHyphenation();
  const out = src.replace(/\.txt$/, ".pdf");
  writeFileSync(out, await syntheticPdf(lines));
  console.log(`wrote ${out} (${lines.length} lines)`);
}
void main();
