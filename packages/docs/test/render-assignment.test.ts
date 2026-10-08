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

  it("renders a kb_brief over more than one page, with the hypotheses table and sources (D113)", async () => {
    const para = (w: string, n: number) => Array.from({ length: n }, () => w).join(" ");
    const markdown = [
      "# Acme EMEA: the proof exists, it is not on the pages yet",
      "## What I see", para("observed", 300),
      "## Hypotheses",
      "| Hypothesis | Basis | Innocent alternative | Confidence | 30-day test |",
      "|---|---|---|---|---|",
      "| EMEA proof is not surfaced | Pages and stories | Deliberate US focus | likely | Add one EMEA quote |",
      "## One asset you could ship", para("asset", 400),
    ].join("\n");
    const slots = { headline: "Acme EMEA: the proof exists, it is not on the pages yet", why_now: "x", what_you_do_well: "x", what_i_see: "x", hypotheses: "x", sample_asset: "x", questions: "x", who_i_am: "x" };
    const pdf = await renderAssignmentPdf(
      { layout: "kb_brief", template_id: "pmm_brief", slots, note: "n", citations: [{ claim_id: "c1", source_url: "https://acme.test/nis2", observed_at: "2026-10-01", text: "x" }], markdown, word_count: 900 },
      { candidateName: "Asha Rao", companyName: "Acme" },
    );
    const text = await extractCvText(pdf, PDF_MIME);
    expect(text.pages).toBeGreaterThan(1);
    expect(text.text).toContain("Acme EMEA");
    expect(text.text).toContain("Innocent alternative");
    expect(text.text).not.toContain("|---");
    expect(text.text).toContain("https://acme.test/nis2");
  });
});
