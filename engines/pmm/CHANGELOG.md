# PMM engine changelog

## 0.4.0 (2026-10-20) DRAFT, research-only
- From the Courageous Careers PMM guide (Yi Lin Pei, 2026; one practitioner, coach marketing material), D147:
  - Assignment critic: the brief states the customer's need in the customer's own words when the claims include customer voices.
  - core_competencies (research and insights, positioning and messaging, launch and GTM, enablement): the candidate's clearest
    skill from CV evidence steers the sample asset type, among assets that close the gap. cv_terms are inferred and need expert input.

## 0.3.0 (2026-10-08) DRAFT, research-only
- Contacts: at most the hiring manager (top lead for the stage) plus the recruiter per company (contact_mix one_lead_plus_recruiter; D119).
- Brief headings: each visible heading is written per company as a point-first line; section types stay fixed (D120). Templates use {{<section>_heading}}.

## 0.2.0 (2026-10-08) DRAFT, research-only
- Assignment: kb_brief layout (KB §Q8 sections 0-7), 800-1,000 words plus a note of 100 words or less, template by level and lane, optional user-recorded Loom (D113, D118). Templates rewritten for the 8 sections.
- Stakeholder map by company stage and lane from PR §6 (D116); KB keeps the recruiter at every stage.
- Prefilter guards: titles with "product marketing", "demand gen" or "demand generation" are never excluded by default (D117).
- From PR where KB is silent: heuristics H5, H6, H7, H12; a 25-50 word first-message target under the 100-word cap; 4 assignment critic criteria (ICP clarity, positioning against real alternatives, test and metric per recommendation, clear over clever). Conflicts listed in GAPS.md.

## 0.1.1 (2026-10-08) DRAFT, research-only
- Applied Manish's decisions from the claude.ai handoff of 2026-10-08 (D107 to D114): role-family exclusions for content and execution marketing (titles inferred), growth not a main target, pricing only as questions, Director 30-60-90 for interviews only, two follow-ups. KB stays primary (D107).
- Not yet done: the brief-length and template-by-level code change (D113, design needs approval, Q35) and the PR gap-fill (file missing, Q34).

## 0.1.0 (2026-10-08) DRAFT, research-only
- First draft from docs/research/pmm-playbook-research.md (Q1-Q13) and docs/research/launch-niche-report.md. Every rule cites file and section.
- No expert questionnaire answers yet (D96). Gaps in GAPS.md; source conflicts in QUESTIONS Q27-Q33.
- Templates: pmm_brief, senior_pmm_brief, director_priorities, demand_gen_brief; outreach angles apply_then_message, brief_with_note.
- Eval set evals/v1: 10 fictional DRAFT profiles. Demo-model evals only; no live run until Q21 is settled and Manish approves the engine.
