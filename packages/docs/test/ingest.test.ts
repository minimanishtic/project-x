import { describe, expect, it } from "vitest";
import { CV_MAX_BYTES, CvIngestError, DOCX_MIME, PDF_MIME, extractCvText } from "../src/ingest";
import { LAYOUT_CV, blankPdf, layoutPdf, syntheticDocx, syntheticPdf } from "./fixtures";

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

// FB4 (2026-11-24): a real CV came out with a date glued to a job title ("Dec 2016Founding Engineer" in the made-up
// file below): the file draws the right-aligned dates first and
// the title after them on the same line, and the pieces were joined with nothing between them.
describe("extractCvText on a PDF with text in more than one place on a line", () => {
  it("keeps a job title apart from the dates drawn before it on the same line", async () => {
    const { text } = await extractCvText(await layoutPdf(), PDF_MIME);
    for (const job of LAYOUT_CV.jobs) {
      expect(text).toContain(job.dates);
      expect(text).toContain(job.title);
    }
    expect(text).not.toMatch(/\d{4}(Category|Founding)/);
    expect(text).toMatch(/Dec 2016\sFounding Engineer/);
  });

  it("keeps the columns of a skills block apart", async () => {
    const { text } = await extractCvText(await layoutPdf(), PDF_MIME);
    const words = text.split(/\s+/);
    for (const skill of LAYOUT_CV.skills.flat()) expect(text).toContain(skill);
    expect(words).not.toContain("packagingStakeholder");
    expect(words).not.toContain("managementMarket");
  });

  it("starts a new line when the next piece of text sits on another line of the page", async () => {
    // The name is in a larger size on its own line; the file does not mark the line end.
    const { text } = await extractCvText(await layoutPdf(), PDF_MIME);
    expect(text.split("\n").slice(0, 2)).toEqual(["Rohan Mehta", "Jun 2019 - Mar 2024 Category Lead | Example Learning Pvt Ltd, Pune"]);
  });

  it("does not put a space inside a line of running text", async () => {
    const { text } = await extractCvText(await layoutPdf(), PDF_MIME);
    expect(text).toContain("Grew the exam category from 2 Cr to 14 Cr ARR with 40K+ paid learners.");
    expect(text).toContain("Bootstrapped an online store with 2 co-founders across design and support.");
  });

  it("reads a plain one-column CV exactly as before", async () => {
    const { text } = await extractCvText(await syntheticPdf(), PDF_MIME);
    expect(text.split("\n")).toEqual([
      "Asha Rao",
      "Senior Product Manager, Bengaluru",
      "Experience",
      "Example Payments Pvt Ltd, Senior Product Manager, 2021-03 to present",
      "Led checkout redesign that lifted conversion by 18% across 2.4M monthly",
      "users.",
      "Built a merchant onboarding flow that cut time to first transaction from 9 days",
      "to 3 days.",
      "Managed a team of 6 product managers and 2 designers.",
      "Example Retail Tech, Product Manager, 2017-06 to 2021-02",
      "Launched a loyalty program that reached 400k members in 12 months.",
      "Reduced refund handling cost by 30% through self-serve returns.",
      "Education",
      "Example Institute of Management, MBA, 2017",
      "Skills: Product strategy, experimentation, SQL, onboarding, payments",
    ]);
  });
});
