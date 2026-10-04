import { describe, expect, it } from "vitest";
import { PDF_MIME, extractCvText } from "../src/ingest";
import { renderAssignmentPdf } from "../src/render-assignment";

describe("renderAssignmentPdf", () => {
  it("renders a one-page PDF with the slots and sources", async () => {
    const pdf = await renderAssignmentPdf(
      {
        template_id: "teardown_3_fixes",
        slots: {
          title: "Shorter signup for Acme",
          problem_statement: "New users face a 6-step signup.",
          why_it_matters: "Each step loses people.",
          move_1: "Cut signup to email.",
          move_2: "Ask profile questions later.",
          move_3: "Track drop-off weekly.",
          matching_win: "I cut time to first transaction from 9 days to 3 days.",
          opening_question: "Which step loses the most people?",
        },
        citations: [{ claim_id: "c1", source_url: "https://reviews.test/1", observed_at: "2026-09-01", text: "x" }],
        markdown: "",
        word_count: 60,
      },
      { candidateName: "Asha Rao", companyName: "Acme" },
    );
    const text = await extractCvText(pdf, PDF_MIME);
    expect(text.pages).toBe(1);
    expect(text.text).toContain("Shorter signup for Acme");
    expect(text.text).toContain("https://reviews.test/1");
  });
});
