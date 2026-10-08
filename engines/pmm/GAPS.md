# PMM engine: gaps (what none of the sources covers)
Sources read in full on 2026-10-08: docs/research/pmm-playbook-research.md (KB, Q1-Q13), its PDF export
(docs/research/pmm-knowledge-base-part-1.pdf; same text, compared per question), docs/research/launch-niche-report.md (NR),
docs/research/pmm-practitioner-research.md (PR, added 2026-10-08). KB is primary; PR and NR only fill KB's gaps (D107).
Each gap below is empty or a marked PLACEHOLDER in engine.yaml, waiting for expert answers (D96).

| # | Engine part | What is missing | Where it shows in engine.yaml |
|---|---|---|---|
| G1 | Stakeholder map by company stage | Filled from PR §6 (D116): titles by stage (seed/A, B/C, growth/public) and lane. PR marks the late-stage recruiter row as unverified; KB keeps the recruiter at every stage. Experts still to confirm the titles. | stakeholder_map (stages, lanes) |
| G2 | Rubric weights | No numeric weights for company-fit or role criteria. Only KB Q4 gives signal points. | selection_rubric / role_rubric weights (equal PLACEHOLDERS) |
| G3 | Score thresholds and escalation band | No PMM-specific approve/review cut-offs. | thresholds (copied from engines/product, uncalibrated) |
| G4 | Signal timing | Upmarket / new-segment window given only as "weeks" (KB Q4); acquisition and funding count 3-9 months *after* the event, which our windows (starting at day 0) cannot express. | signals: upmarket_or_new_segment_move (60-day posting window from KB Q7 applied), acquisition, funding_round |
| G5 | Not-measurable signals | A PMM leaving (backfill) and visible messaging drift: KB Q4 says neither can be measured from outside at scale. | not included |
| G6 | Follow-up length and spacing | No source gives a follow-up word limit. Count is 2 (D112). Spacing stays a PLACEHOLDER inside KB §Q8's 'about 4-7 days'. PR gives a first-message target (25-50 words, sales proxy), added as guidance under KB's 100-word cap. | critic_rules.max_words_follow_up (reuses the 100-word cap) |
| G7 | Default exclusions | Role families decided (D108) and the inferred titles approved with guards (D117). No PMM-specific excluded industries. | prefilter.default_excluded_role_families, role_family_exclusion_guards; industries empty |
| G8 | CV format rules | No CV format guidance for PMM roles. | cv_rules.format empty |
| G9 | Eval data | No PMM CVs or test profiles. engines/pmm/evals/v1 holds 10 fictional DRAFT profiles; real validation needs a consented practitioner CV (Q21). | evals/v1 |
| G10 | Hiring-side view | KB says "Part 2 focuses entirely on the HR and recruiter view"; neither file contains Part 2. | none |
| G11 | Thin families | Growth/PLG is not a main target (D109). Partner/ecosystem PMM: KB Q1 marks the evidence thin and counts it as no family. | role_rubric guidance only |
| G12 | Industries inside B2B SaaS | No list of B2B SaaS sub-industries to target or avoid. | none |
| G13 | In-app use | `pmm` is not in the database's profiles.function constraint or the onboarding picker (needs Manish's approval of the engine, then BUILD_PLAN S.5 and a migration). | n/a |

| G14 | Brief length and template choice in code | Done (D118): kb_brief layout, 800-1,000 words, note of 100 words or less, template by level. Open: fixed headings vs KB's 'every heading states its point' (Q37). | assignment, assignment_templates |
| G15 | Practitioner research (PR) | Added (Q34 closed). Applied: stakeholders by stage, H5/H6/H7/H12, first-message length, 4 critic criteria. Not applied (outside the handoff's list): see 'PR not yet used' below. | see below |

Source conflicts Q27 to Q33 were decided by Manish on 2026-10-08 (D108 to D114). KB is primary; other sources only fill KB's gaps (D107).

## PR heuristics H1 to H13 against KB §Q6
- Already in KB §Q6 (not added again): H1 and H3 (too many audiences), H2 (comprehension failure), H4 (generic value proposition), H8 and H9 (inconsistent story across touchpoints, incl. the demo call), H10 (friction in a product-led funnel).
- Added to problem_playbook.guidance (KB has none): H5 (coined category), H6 (positioned against named competitors, not the status quo), H7 (reviews vs site), H12 (ad persona vs homepage persona; ad libraries are low-confidence in KB §Q5).
- Not added, conflict with KB: H11 and H13 (see below).

## PR vs KB conflicts (KB wins, D107)
1. Who first: PR sends the artifact to the hiring manager as the opener; KB §Q8/§Q12: referral first, apply, then message (D110).
2. Recruiter: PR contacts the recruiter only at late stage; KB §Q12 keeps the recruiter (logistics, fast screen) at every stage.
3. Length: PR's artifact is one page, read in about 3 minutes; KB §Q8 is 800-1,000 words, 3-4 minutes (D113).
4. Directors: PR proposes a diagnosis plus a 30-60-90 listening plan, or only a point of view with the artifact on request (PR Recommendations 5); KB §Q8/§Q10 and D111: the director_priorities brief, no 30-60-90.
5. Call to action: PR's example ask "Worth 15 minutes to pressure-test?"; KB §Q12 bans "worth 15 minutes?" (critic_rules.banned_phrases).
6. Loom: PR suggests 3-5 minutes (inference); KB §Q8: 2 minutes or less.
7. H11 (review spike after a pricing change means a pricing problem): KB §Q6/§Q7 and D110: pricing only as questions; reviews are biased evidence (KB §Q5).
8. H13 (demand gen measured on MQL volume): an inside measurement claim; KB §Q10 never claims attribution or conversion from outside, and KB §Q6 lists "low inbound means bad demand gen" as a misreading.
9. Funding: PR rates a round under 6 months 'High' (marked unverified); KB §Q4: funding is weak alone and counts 3-9 months after. Unchanged.
10. Wayback: PR compares 12-24 months; KB §Q5/§Q6 uses snapshots 12 and 6 months back. Unchanged.

## PR not yet used (outside the 2026-10-08 handoff's list)
PR's company-selection weights (hiring_need 0.35, trigger_recency 0.25, artifactability 0.25, reachability 0.15; PR marks them inference) could inform G2. Also: PR red flags (JD is demand gen in disguise, tool-checklist JDs, GTM-plan take-homes), the 8/4/3 target mix, a grade-5 reading level for outreach (Lavender, proxy), per-level format variants (hero rewrite, Dunford teardown, ad-to-landing-page audit) and the LinkedIn content guidance. Contacts per company: Q36.

## Outcome anecdotes (D114; not evidence of effect)
KB §Q12 Part 2 (field study of 37 public teardown posts) counts 2 job outcomes, both from a constructive teardown sent with the application or brought to the interview:
1. A job seeker attached a BlinkMoney homepage and product teardown to the application and was interviewed: https://www.linkedin.com/posts/sahil-jain-7a374b199_blinkmoney-activity-7484599560082825216-E2sh
2. KB's table counts a second outcome (a job interview after a public teardown) but names no separate source for it. Not verified.
NR (summary; Three evidence holes) finds no reply, interview or offer data for unsolicited assignments in any function.
