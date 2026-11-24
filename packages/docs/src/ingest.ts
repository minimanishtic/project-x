// CV ingest (BUILD_PLAN 1.5, SPEC 14): text-layer PDFs via unpdf, DOCX via mammoth. Scanned PDFs are rejected.
// Docs: https://github.com/unjs/unpdf (extractTextItems, getDocumentProxy), https://github.com/mwilliamson/mammoth.js
import mammoth from "mammoth";
import { extractTextItems, getDocumentProxy, type StructuredTextItem } from "unpdf";

export const CV_MAX_BYTES = 5 * 1024 * 1024; // SPEC 8: 5 MB max
export const PDF_MIME = "application/pdf";
export const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** Shown to the user as-is (SPEC 14). */
export class CvIngestError extends Error {
  constructor(
    public readonly code: "too_large" | "unsupported_type" | "scanned_pdf" | "empty" | "unreadable",
    message: string,
  ) {
    super(message);
    this.name = "CvIngestError";
  }
}

export interface ExtractedCv {
  text: string;
  pages: number | null;
  kind: "pdf" | "docx";
}

/** Average non-space characters per page below which a PDF is treated as a scan without a text layer. */
const MIN_CHARS_PER_PAGE = 100;

export async function extractCvText(bytes: Uint8Array, mime: string): Promise<ExtractedCv> {
  if (bytes.byteLength > CV_MAX_BYTES) throw new CvIngestError("too_large", "This file is over 5 MB. Upload a smaller PDF or Word file.");
  if (mime === PDF_MIME) return extractPdf(bytes);
  if (mime === DOCX_MIME) return extractDocx(bytes);
  throw new CvIngestError("unsupported_type", "Upload your CV as a PDF or a Word (.docx) file.");
}

async function extractPdf(bytes: Uint8Array): Promise<ExtractedCv> {
  let pages: number;
  let text: string;
  try {
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    // unpdf README, "extractTextItems": one array of positioned pieces of text per page (x, y, width, fontSize, hasEOL).
    const res = await extractTextItems(pdf);
    pages = res.totalPages;
    text = clean(res.items.map(pageText).join("\n").replace(/[^\S\n]+/g, " ").replace(/ ?\n ?/g, "\n"));
  } catch {
    throw new CvIngestError("unreadable", "We could not read this PDF. Try exporting it again from your editor.");
  }
  if (text.replace(/\s/g, "").length / Math.max(1, pages) < MIN_CHARS_PER_PAGE) {
    throw new CvIngestError(
      "scanned_pdf",
      "This PDF looks like a scan or image, so we cannot read its text. Upload the original PDF or a Word file instead.",
    );
  }
  return { text, pages, kind: "pdf" };
}

/**
 * The text of one page. The file gives pieces of text in the order it draws them, and marks a line end only inside
 * one run of text. unpdf's own extractText joins the pieces with nothing between them, so a job title drawn after
 * its right-aligned dates came out glued to them ("Dec 2016Founding Engineer"), and a name in a larger size ran into the next line
 * (FB4, 2026-11-24). Here two pieces that have ink on both sides of the join are kept apart when the page keeps them
 * apart: a new line when the next piece sits on another line, a space when it sits elsewhere on the same line.
 * Pieces that follow each other directly are joined as before, so no space lands inside a word.
 */
function pageText(items: StructuredTextItem[]): string {
  let out = "";
  let prev: StructuredTextItem | null = null;
  for (const item of items) {
    if (item.str.trim() !== "") {
      const sep = prev ? separator(prev, item) : "";
      if (sep === "\n" && !/\n[^\S\n]*$/.test(out)) out = `${out.replace(/[^\S\n]+$/, "")}\n`;
      else if (sep === " " && !/\s$/.test(out)) out += " ";
      prev = item;
    }
    out += item.hasEOL ? `${item.str}\n` : item.str;
  }
  return out;
}

/** What the page puts between two pieces of text that follow each other in the file: nothing, a space or a line break. */
function separator(a: StructuredTextItem, b: StructuredTextItem): "" | " " | "\n" {
  // Right-to-left and vertical text move the other way; leave those as the library gives them.
  if (a.dir !== "ltr" || b.dir !== "ltr") return "";
  const size = Math.max(a.fontSize, b.fontSize) || 1;
  // More than half a letter height up or down is another line (a superscript moves less than that).
  if (Math.abs(b.y - a.y) > 0.5 * size) return "\n";
  const gap = b.x - (a.x + a.width);
  // Same line: the next piece starts well before the end of this one (drawn out of order) or well after it (a column).
  return gap < -0.5 * size || gap > 0.3 * size ? " " : "";
}

async function extractDocx(bytes: Uint8Array): Promise<ExtractedCv> {
  let text: string;
  try {
    const res = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    text = clean(res.value);
  } catch {
    throw new CvIngestError("unreadable", "We could not read this Word file. Save it again as .docx and retry.");
  }
  if (text.length < 100) throw new CvIngestError("empty", "This file has almost no text. Upload your full CV.");
  return { text, pages: null, kind: "docx" };
}

function clean(s: string): string {
  return s.replaceAll(String.fromCharCode(0), "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
