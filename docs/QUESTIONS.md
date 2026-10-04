# QUESTIONS for Manish

Format: ID | date | phase | question | context | status. Answered items stay with the answer.

| ID | Date | Phase | Question | Context | Status |
|---|---|---|---|---|---|
| Q1 | 2026-10-04 | A | Move D7 (name + domain) to Phase 0? | D3 says Google verification is submitted in Phase 0, but verification needs a verified domain and live legal pages; D7 is only due before Phase 2. | Open |
| Q2 | 2026-10-04 | A | Is a Google OAuth client needed in Phase 0 for Google sign-in (task 0.6)? | SETUP_CHECKLIST lists the OAuth client only before Phase 4. Supabase Google sign-in needs its own client ID/secret. | Open |
| Q3 | 2026-10-04 | A | Does task 0.8 (Claude adapter + Langfuse test trace) run live in Phase 0? | Anthropic key is listed "Before Phase 1". Proposed: fixtures in Phase 0 unless the key arrives early. | Open |
| Q4 | 2026-10-04 | A | Campaign state machine vs per-company gates | SPEC 12.2 has one campaign state (await_g3_g4, enriching, drafting) but Gates 3 to 5 are per company in child runs. Proposed: campaign states for cycle-level stages plus a per-company status on user_companies. | Open |
| Q5 | 2026-10-04 | A | Contacts per company: 2 to 4 (SPEC 4.1) vs cap 45 = 3 per company (SPEC 16)? | 15 companies x 4 = 60 > 45. | Open |
| Q6 | 2026-10-04 | A | Where does payment sit in onboarding? | SPEC 19 puts "pay" in /onboarding (Gate 1); SPEC 4.1 Gate 1 has no pay step; 0.11 blocks campaign start without a subscription. | Open |
| Q7 | 2026-10-04 | A | Model table (SPEC 11.1) | Top tier "to confirm". Current models: Opus 5.5, Sonnet 5, Haiku 4.5 (Fable 5.1 also exists). IDs and prices to confirm against current docs in Phase 0. | Open |
| Q8 | 2026-10-04 | A | Collision control starvation | One outreach per contact per 30 days across all users can exhaust contacts for popular companies. Fallback behaviour undefined. | Open |
| Q9 | 2026-10-04 | A | Scope of problem_statements ("Global base") | Not defined in SPEC 7. Proposed: global cache table, no client policies, served by server code. | Open |
| Q10 | 2026-10-04 | A | Phase A end: push branch + PR? | BUILD_PLAN says every phase pushes phase-<id> and opens a PR; Phase A commits to main and there is no remote yet. Proposed: Phase A stays local on main. | Open |
| Q11 | 2026-10-04 | A | Audit questions Q-A1 to Q-A8 | See docs/GODS_I_AUDIT.md section 10 (geographies, board scraping vs ATS feeds, LinkedIn company data, follow-up delays, CXO seniority conflict, second email verifier, Gods-i data for calibration, disagreements with section 7). | Open |
| Q12 | 2026-10-04 | A | Approve SPEC/BUILD_PLAN edits | See docs/GODS_I_AUDIT.md section 9 (14 items). Not applied. | Open |
