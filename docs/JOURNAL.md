# JOURNAL: session log
Append-only, newest entry at the top. One entry per session, 10 lines at most. Point to D-numbers and Q-numbers instead of restating them.

## 2026-10-07 · Handoff 2026-10-07: billing, US only, one working loop
- Did: applied the claude.ai handoff of 2026-10-07; added the docs-only verify rule first and committed the pending STATE, Q25/Q26 and journal edits under it; checked Q15 on the deprecations page.
- Changed: CLAUDE.md (one working loop, docs-only verify rule), SPEC.md, BUILD_PLAN.md (Segment test S.1 to S.6), DECISIONS.md (D98 to D102; D13 and D52 annotated), QUESTIONS.md (Q23, Q25, Q26 closed; Q15 updated).
- Learned: Haiku 4.5 is Active, retirement "not sooner than 2026-10-15", no notice yet (at least 60 days' notice); 7 small-tier agents use it (A1, A2, A4, A5, A9, A11, A13).
- Next: Q21, Q22, Q24 and the expert answers from Manish; A1 checker fix; Razorpay when the billing prompt arrives.
- Spend: none

## 2026-10-07 · Project memory setup and first claude.ai handoff
- Did: created BRIEF.md, STATE.json, JOURNAL.md and docs/research/ (index, interviews/); added the session routine and BRIEF/STATE imports to CLAUDE.md; applied the handoff for 2026-10-05 to 2026-10-07.
- Changed: CLAUDE.md ("DRAFT: needs expert input"), DECISIONS.md (D93 to D97; D89 superseded), QUESTIONS.md (Q21 to Q24 opened). No journal or state file existed to migrate.
- Learned: the two research files BRIEF cites are not in the repo yet; the local usage_ledger holds test rows, not real spend; Product is still the only function in the onboarding picker while BRIEF says it stays hidden (see Q23); BRIEF conflicts logged as Q25 (Razorpay vs Stripe) and Q26 (US only vs US and India). pnpm verify timed out under machine load (load avg 10 to 22, other apps), so the STATE commit is pending.
- Next: Manish adds the research files and answers Q21 to Q24; PMM engine from expert answers (D96).
- Spend: none
