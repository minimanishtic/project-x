import { describe, expect, it } from "vitest";
import { CV_MAX_BYTES, CvIngestError, DOCX_MIME, PDF_MIME, extractCvText } from "../src/ingest";
import { blankPdf, syntheticDocx, syntheticPdf } from "./fixtures";

describe("extractCvText", () => {
  it("reads a text-layer PDF", async () => {
    const r = await extractCvText(await syntheticPdf(), PDF_MIME);
    expect(r.kind).toBe("pdf");
    expect(r.pages).toBe(1);
    expect(r.text).toContain("lifted conversion by 18%");
  });

  it("reads a DOCX", async () => {
    const r = await extractCvText(await syntheticDocx(), DOCX_MIME);
    expect(r.kind).toBe("docx");
    expect(r.text).toContain("Example Retail Tech");
  });

  it("rejects a PDF without a text layer with a clear message", async () => {
    const err = await extractCvText(await blankPdf(), PDF_MIME).catch((e) => e);
    expect(err).toBeInstanceOf(CvIngestError);
    expect(err.code).toBe("scanned_pdf");
    expect(err.message).toMatch(/scan or image/);
  });

  it("rejects oversized and unsupported files", async () => {
    await expect(extractCvText(new Uint8Array(CV_MAX_BYTES + 1), PDF_MIME)).rejects.toMatchObject({ code: "too_large" });
    await expect(extractCvText(new Uint8Array(10), "image/png")).rejects.toMatchObject({ code: "unsupported_type" });
    await expect(extractCvText(new Uint8Array([1, 2, 3]), PDF_MIME)).rejects.toMatchObject({ code: "unreadable" });
  });
});
