# Free local demo run, PMM (D159 step 3): 2026-10-23

What: the whole app in a real browser (Playwright), as the fictional PMM user Jordan Ellis (fixtures/cv, D163), on the
offline demo model with recorded fixtures. Paid keys were blanked for both processes (checked: LLM_MODE=demo, no
Anthropic, Apify or Razorpay key visible). Spend: none.

Path covered: home, sign in (magic link via Mailpit), pay (local test subscription), CV upload and parse, preferences,
start, Gate 1 confirm, Gate 2 shortlist (3 approved, 12 skipped), Gate 3 assignment, Gate 4 roles and CV, Gate 5 email,
"I sent it", reply "interested", dashboard. All steps worked. The saved profile was function pmm, US, product_marketing,
senior_manager and director, $170k USD.

What a demo run cannot judge: content quality (every agent output is filler), company fit, CV parsing (the demo parser
splits each PDF line into a bullet), contacts (the demo list is product titles only). Those wait for the live run (V8).

## Findings

| # | Where | Finding | Severity | Suggested fix |
|---|---|---|---|---|
| F1 | Gate 3, /app/company/<id> | The brief is shown as raw markdown in a monospace box: "#" and "##" headings, the hypothesis table as pipes, [c1] markers. The recipient page /b/<token> renders the same brief properly. The user reviews 800 to 1,000 words in the worse view. | High (the paid deliverable) | Render the review view with the /b/<token> renderer. |
| F2 | Dashboard Gate 1 and Settings | "Check your CV and preferences in setup" links to /onboarding, which redirects to /app once a search exists. The user cannot review or fix the CV or preferences at Gate 1. | High | Let /onboarding (or a profile page) open while the campaign is at Gate 1, and from Settings. |
| F3 | Roles stage, trigger/src/stages/roles.ts:94 | If no posting matches the focus words, all postings that passed the filters are scored instead, so a PMM user can get Product Manager roles. Demo jobs are always "Senior Product Manager", so it showed up here. | Medium, needs a decision (Q54) | Show "no PMM role open here" instead of the fallback, or keep it with a label. |
| F4 | Onboarding preferences | "Global capability centre" stage is still offered (India concept; US only, S.4). | Low | Hide it like IN and INR. |
| F5 | Onboarding | The waitlist lists "Marketing" right under the PMM function line. | Low | Drop "Marketing" from the waitlist or rename it ("Other marketing roles"). |
| F6 | Gate 2 decision list | Rows are labelled "Company 1", "Company 2" instead of names; selection buttons expose no pressed state; "Skip all" silently replaces earlier approvals. | Medium | Name the rows; aria-pressed; make "Skip all" skip only undecided rows. |
| F7 | Dashboard | After "Confirm profile and start" the page showed "Running: finding and scoring companies" next to a company already "Needs you"; a reload fixed it. | Low (C7 covers auto-refresh) | C7. |
| F8 | Onboarding | No header or sign-out on /onboarding; no "Saved" confirmation after saving preferences. | Low | Add both. |
| F9 | Home page | Still the generic draft: "one-page piece of work" (PMM is 800 to 1,000 words), button "Start" not "Start for $99/month". | Known (C4) | C4. |
| F10 | User emails | All six gate emails were generated and skipped by EMAIL_ALLOWLIST (correct). Subjects start "Project X:". | Known (Q41) | Brand decision. |

Not checked: the assignment PDF download (visual), the follow-up texts, Settings and cancel.
