// CV ingest (BUILD_PLAN 1.5, SPEC 14): text-layer PDFs via unpdf, DOCX via mammoth. Scanned PDFs are rejected.
// Docs: https://github.com/unjs/unpdf (extractText, getDocumentProxy), https://github.com/mwilliamson/mammoth.js
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";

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
    const res = await extractText(pdf, { mergePages: true });
    pages = res.totalPages;
    text = clean(res.text);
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
