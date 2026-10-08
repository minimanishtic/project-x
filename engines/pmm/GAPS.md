# PMM engine: gaps (what none of the sources covers)
Sources read in full on 2026-10-08: docs/research/pmm-playbook-research.md (KB, Q1-Q13), its PDF export
(docs/research/pmm-knowledge-base-part-1.pdf; same text, compared per question), docs/research/launch-niche-report.md (NR).
Each gap below is empty or a marked PLACEHOLDER in engine.yaml, waiting for expert answers (D96).

| # | Engine part | What is missing | Where it shows in engine.yaml |
|---|---|---|---|
| G1 | Stakeholder map by company stage | No source maps titles to company stage. KB Q12 ranks contacts by relationship (strong ties, weak ties, hiring manager, recruiter, founder at startups); KB Q4 names CMO / VP Marketing / CPO as warm paths. The schema also has no stage dimension. | stakeholder_map (flat list; "Head of Product Marketing" as hiring manager is an inference) |
| G2 | Rubric weights | No numeric weights for company-fit or role criteria. Only KB Q4 gives signal points. | selection_rubric / role_rubric weights (equal PLACEHOLDERS) |
| G3 | Score thresholds and escalation band | No PMM-specific approve/review cut-offs. | thresholds (copied from engines/product, uncalibrated) |
| G4 | Signal timing | Upmarket / new-segment window given only as "weeks" (KB Q4); acquisition and funding count 3-9 months *after* the event, which our windows (starting at day 0) cannot express. | signals: upmarket_or_new_segment_move (60-day posting window from KB Q7 applied), acquisition, funding_round |
| G5 | Not-measurable signals | A PMM leaving (backfill) and visible messaging drift: KB Q4 says neither can be measured from outside at scale. | not included |
| G6 | Follow-up length and spacing | No word limit for follow-ups. Count is decided (2, D112); spacing stays a PLACEHOLDER inside KB §Q8's 'about 4-7 days'. | critic_rules.max_words_follow_up (reuses the 100-word cap) |
| G7 | Default exclusions | Role families decided (D108: content and execution marketing out); the exclusion titles are inferred from NR, no source lists them. No PMM-specific excluded industries. | prefilter.default_excluded_role_families (inferred titles); industries empty |
| G8 | CV format rules | No CV format guidance for PMM roles. | cv_rules.format empty |
| G9 | Eval data | No PMM CVs or test profiles. engines/pmm/evals/v1 holds 10 fictional DRAFT profiles; real validation needs a consented practitioner CV (Q21). | evals/v1 |
| G10 | Hiring-side view | KB says "Part 2 focuses entirely on the HR and recruiter view"; neither file contains Part 2. | none |
| G11 | Thin families | Growth/PLG is not a main target (D109). Partner/ecosystem PMM: KB Q1 marks the evidence thin and counts it as no family. | role_rubric guidance only |
| G12 | Industries inside B2B SaaS | No list of B2B SaaS sub-industries to target or avoid. | none |
| G13 | In-app use | `pmm` is not in the database's profiles.function constraint or the onboarding picker (needs Manish's approval of the engine, then BUILD_PLAN S.5 and a migration). | n/a |

| G14 | Brief length and template choice in code | D113 decided 800-1,000 words plus a short note, template by level. The code still caps every assignment at 450 words in 8 fixed slots and rotates templates; the change needs Manish's approval of the design (Q35). | packages/agents/src/a8-assignment-writer.ts, apps/web, evals |
| G15 | Practitioner research (PR) | The handoff of 2026-10-08 names docs/research/pmm-practitioner-research.md to fill G1, problem heuristics H1 to H13, first-message length and critic criteria. The file is not in the repo (Q34). | none yet |

Source conflicts Q27 to Q33 were decided by Manish on 2026-10-08 (D108 to D114). KB is primary; other sources only fill KB's gaps (D107).

## Outcome anecdotes (D114; not evidence of effect)
KB §Q12 Part 2 (field study of 37 public teardown posts) counts 2 job outcomes, both from a constructive teardown sent with the application or brought to the interview:
1. A job seeker attached a BlinkMoney homepage and product teardown to the application and was interviewed: https://www.linkedin.com/posts/sahil-jain-7a374b199_blinkmoney-activity-7484599560082825216-E2sh
2. KB's table counts a second outcome (a job interview after a public teardown) but names no separate source for it. Not verified.
NR (summary; Three evidence holes) finds no reply, interview or offer data for unsolicited assignments in any function.
