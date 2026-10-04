import { describe, expect, it } from "vitest";
import type { CanonicalCv, TailoredCv } from "@app/schemas";
import { DOCX_MIME, PDF_MIME, extractCvText } from "../src/ingest";
import { cvLayout, renderCvDocx, renderCvPdf } from "../src/render-cv";

const source = {
  name: "Asha Rao", headline: "Senior Product Manager", summary: null, location: null, roles: [], skills: [], awards: [], industries: [],
  seniority: "senior_ic", years_experience: 9, facts: { employers: [], titles: [], dates: [], numbers: [] },
  education: [{ institution: "Example Institute of Management", qualification: "MBA", year: "2017" }],
} as unknown as CanonicalCv;
const tailored: TailoredCv = {
  headline: "Senior Product Manager, payments",
  summary: "Product leader with 9 years in payments and retail.",
  roles: [{ source_role_id: "r1", employer: "Example Payments Pvt Ltd", title: "Senior Product Manager", start: "2021-03", end: "present", bullets: [{ text: "Lifted checkout conversion by 18% across 2.4M monthly users.", source_bullet_ids: ["r1-b1"] }] }],
  skills: ["SQL", "checkout"],
};

describe("CV rendering", () => {
  it("renders the same layout to a one-page PDF and a DOCX", async () => {
    const layout = cvLayout(source, tailored, "Bengaluru | asha@example.test");
    const pdf = await extractCvText(await renderCvPdf(layout), PDF_MIME);
    expect(pdf.pages).toBe(1);
    for (const t of ["Asha Rao", "EXPERIENCE", "2021-03 to Present", "18% across 2.4M", "MBA, Example Institute of Management, 2017"]) expect(pdf.text).toContain(t);
    const docx = await extractCvText(await renderCvDocx(layout), DOCX_MIME);
    for (const t of ["Asha Rao", "Experience", "18% across 2.4M", "SQL, checkout"]) expect(docx.text).toContain(t);
  });
});
