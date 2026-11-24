# IMPROVEMENTS: what Manish noticed while using the product, and how to fix each

A running list for the improvement sprint. Each entry says what he saw, what he wants, and a cue for the fix, so the
work can be picked up in a later session without this conversation. New entries go at the bottom with the next number.
An entry that changes what the product is (not only how it looks) also gets a row in `docs/QUESTIONS.md` or
`docs/DECISIONS.md`; the number is given in the entry. Status: open, decided, building, done.

Source of entries FB1 to FB4: the paid end-to-end run (V10), run 1, 2026-11-24. Manish played the candidate. He stopped
at the CV step. Until then sign-up with Google and the test payment worked.

## FB1. Landing page: lead with the problem, drop the price button, add a demo video
Status: open. Needs a decision first (Q73), because BRIEF still describes "Start for $99/month".

What he saw: the home page did not give him the confidence to press Start. The heading, the line under it and the body
text do not name the reader's situation.

What he wants:
- Open with the problem, in the heading and the text under it. The reader has been laid off. They have money but are
  careful where they spend it. They are actively looking. Their referrals are used up, and a new one has to be built.
  They are tired of mass applications and cold outreach that go nowhere, and the work of running a job hunt wears them out.
- Say that mass applying rarely works, with the figures that show it.
- Then the answer: a targeted approach, where your strengths meet a need a company already has. The product fills that gap.
- Remove the "$99 a month" button. Put "Watch how it works" in its place.
- A video on the right side of the page: his product demo. A placeholder until he uploads the file.
- "Start" stays. The copy and the video are what give the confidence to press it.

Cue for the fix:
- This is task C4 (landing page). Write the copy as a draft for his approval; he approves wording.
- Every figure about mass applications must come from `docs/research/` (niche report, PMM playbook research) with its
  source. Do not write a number from memory.
- Layout: two columns on wide screens (text and buttons left, video right), one column on phones with the video under
  the buttons. `apps/web/app/page.tsx`; the video is a placeholder block with a fixed 16:9 frame until the asset exists.
- "Watch how it works" plays or scrolls to the video. Price moves to the pricing page only.
- BRIEF says one landing page with the button "Start for $99/month" going to checkout. That line has to change on his
  word (Q73, together with Q69).

## FB2. After sign-up, show the product before asking for money
Status: open. Needs a decision first (Q74): it reverses D139 (pay, then CV) and touches the money flow.

What he saw: straight after signing up he met the subscription step at the top of the page, then CV, preferences, start.
He had only read the landing page. Going from a first sign-up to $99 a month needs trust he does not have yet.

What he wants:
- Let a new user look around before paying: how the product works, which sections exist, what they will be able to do
  and what they will receive.
- A left panel with the sections (he named profile, dashboard, settings, billing) and the right side showing the chosen
  section. Profile shows the candidate's details. Dashboard shows the shortlist, the pipeline and the numbers tracked
  through the search, the same things the demo video shows.
- Pricing belongs at the top of the site, not in the left panel. Billing is its own section.
- Study how other SaaS products and the closest competitors bring a new user in before designing this.
- He expects a large change to the flow, and wants enough to see that paying feels safe, without giving everything away.

Cue for the fix:
- Decide what an unpaid account can see and do (Q74). Options to put to him, with what each costs us:
  (a) the whole app is open with example data and plain "this is what you will see" states, payment is asked when the
  user presses "Start my search" (costs nothing before payment);
  (b) as (a), and the user's own CV is read and preferences saved before payment (costs about $0.02 to $0.04 per CV read);
  (c) as (b), and a preview of their real shortlist before payment (costs about $7.45 a user: not affordable unpaid).
- The app shell (`apps/web/components/app-shell.tsx`) is today behind an active search: `/app` redirects to
  `/onboarding` until a search exists. The change is to let a signed-in user into the shell at once, with each section
  explaining itself when empty, and to turn onboarding into a guided checklist inside the shell.
- Add Profile (the CV as read, preferences) and Billing (plan, status, cancel; today inside Settings) as sections.
- Payment moves from step 1 to the last step before the search starts. `hasActiveSubscription` already guards the paid
  work; check every paid entry point still requires it (`apps/web/lib/campaign-start.ts`, `/api/cv/parse` limits).
- Before designing: a short review of onboarding in comparable products, written up with screenshots, for his eye.

## FB3. After paying, there is no way back to the product
Status: open. A fix can be built without a product decision.

What he saw: the test payment worked. He ended on Razorpay's own page ("Your subscription is active, next due on
24 December 2026", plan details, "Update payment method"). That page has no link back. He had to type the site's
address again; pressing Back several times walks back through the payment pages, which people avoid.

What he wants: a direct way back to the product, or the payment in a separate tab, so that closing it leaves the
original page, which by then shows the subscription as active.

Cue for the fix:
- Cause: `/api/billing/checkout` creates a Razorpay subscription and sends the browser to its `short_url`, Razorpay's
  hosted page (`packages/integrations/src/razorpay/index.ts`, `createSubscription`). That page has no return address.
- Small fix (his suggestion): open the payment page in a new tab, and let the original page say "Finish the payment in
  the new tab. This page updates by itself" and refresh until the subscription is active (the "confirming" state and
  `AutoRefresh` already exist in `apps/web/app/onboarding/page.tsx`).
- Better fix: Razorpay's in-page checkout for subscriptions, which returns control to our page when the payment
  succeeds, so the user never leaves. Read Razorpay's current subscription checkout documentation before building
  (CLAUDE.md: never write vendor calls from memory); the webhook stays the source of truth for "active".
- Either way, add a test that the user ends on our page with the subscription shown as active.

## FB4. CV upload: a real CV was rejected, and the user waits with nothing to do
Status: built 2026-11-24 on his go (D245), not yet deployed. Deploy needs his word; then he uploads again.

What was built (each with tests):
- The word check ignores punctuation at the edge of a word, accepts a word broken over two lines with a hyphen, and
  finds a word glued to a number. Thresholds and the numbers check are unchanged. `packages/core/src/facts.ts`.
- PDF text is joined by position on the page (new line or space where the page has one). His file: 3 glued
  year-and-title spots before, 0 after; the two fictional CVs come out identical. `packages/docs/src/ingest.ts`.
- A line that still fails after the second try is left out and the CV is kept (at least one job and half of the
  bullets must remain, Q76); the user sees which parts. `dropUnverified` in `packages/agents/src/a1-profile-parser.ts`.
- Preferences open as soon as the file is uploaded; only Start waits for the reading; a search cannot start while a
  CV is being read. `apps/web/lib/onboarding.ts`, `apps/web/lib/campaign-start.ts`, `apps/web/app/onboarding/page.tsx`.
- Messages by whose problem it is, no "a person will check it", a team alert without CV text, and a crashed reading
  no longer stays on "reading". `trigger/src/cv.ts`, `trigger/src/tasks/cv.ts`.
Not done: the reading still takes 30 to 75 seconds (it is one or two model calls); it is only out of the user's way.
Not verified: the real model on his real file after the fix (needs the deploy and his upload).

What he saw: after choosing the file, "Running: reading your CV" for about 50 seconds, then "We could not read your CV
reliably. A person will check it, or upload a cleaner file."

What happened (from the staging database and a local read-only check of the same file):
- The upload itself worked. The file (166 KB PDF) was in our storage straight away.
- The text was taken out of the PDF correctly (6,975 characters).
- The reader (agent A1, small model) turned it into a structured CV twice, and both times our own truth check
  (`verifyAgainstSource` in `packages/agents/src/a1-profile-parser.ts`) rejected the result. First attempt finished 42
  seconds after the upload, the second 30 seconds later. Cost $0.043.
- The rejection was wrong. The check asks "is each word of this line in the CV?" and compares words too literally
  (`normaliseText` and `tokenCoverage` in `packages/core/src/facts.ts`):
  1. Quotation marks stay glued to words. The CV says “Exceeded Expectations”; the check sees the words `"exceeded`
     and `expectations"` and does not find `exceeded` or `expectations`.
  2. A full stop stays glued to the last word of a sentence (`fy'23.` is not `fy'23`).
  3. The PDF text has two columns joined without a space: a date and a job title become `2017Founding Team`, so the
     word "Founding" is not found and the title "Founding Team" is rejected (`extractCvText` in `packages/docs`).
- The fictional test CV is a plain file with none of these, so the fault never showed. Any real CV with quoted
  phrases or a two-column layout can hit it.
- "A person will check it" is not true today: the failure is written to the audit log (`cv.parse_failed`) and nobody
  is told.

What he wants:
- Confirm the upload at once. A file under 5 MB uploads in a moment; say "uploaded" and let the user go on.
- Read the CV in the background while the user fills in function and preferences. Do not make anyone sit and wait,
  even when the reading works.
- Be exact about what failed. An upload problem is the user's to fix and should say so. A reading problem is ours:
  solve it inside, and do not hand it to the user.

Cue for the fix:
1. Make the word check fair, in `packages/core/src/facts.ts`: strip quotation marks and sentence punctuation from the
   edges of words on both sides (keep decimals such as 2.7% and apostrophes inside a word such as fy'25), and treat a
   number glued to a word as two words. Keep the numbers check exactly as strict as it is. Tests first, with a made-up
   CV text that has the three patterns (never commit Manish's CV: it is personal data).
2. Fix the joined columns at the source too if the PDF library allows it: put a space between pieces of text that sit
   apart on the page (`packages/docs`).
3. When the reader still fails its own check twice, do not fail the whole CV: give A1 a code repair that removes only
   the lines that fail (the framework has `repair`, which may only take things out), keep the rest, and show the user
   the result to correct ("Correct something" exists). Only fail when nothing usable is left.
4. Unblock the page: after the upload show "Uploaded. We are reading it in the background." and open step 3
   (preferences) at once. Step 4 (Start) waits for the reading. `apps/web/app/onboarding/page.tsx`: step 3 is tied to
   `cv_json` today; tie it to "a file has been uploaded".
5. Messages: "We could not upload your file" for upload faults (already separate in `CvUpload`); for a scanned or
   empty PDF say what to upload instead; for our own reading fault say "We are still working on your CV. You can go
   on", alert the team (ops alert, like other failures), and stop saying a person will check it unless one will.
6. A browser test: preferences can be filled in while the CV is being read.

## Carried over from earlier tests (not built)
- Pipeline shows the date a message was sent as the UTC date, so it can read a day behind the user's clock.
- A recorded reply cannot be undone. A person skipped at the last review step cannot be brought back.
- Some LinkedIn paths still use email wording ("Approve this email first." and others in `apps/web/lib/outreach.ts`).
- "Queued" and "retrying" are not shown on screen (W7).
- Admin pages keep the old look. There is no dark mode.
- An address is never verified for an email-and-password account (D239 says: later, with a code from inside the product).
- Google's sign-in screen shows the database's technical address until there is a domain.
