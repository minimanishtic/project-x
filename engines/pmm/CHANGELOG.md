# PMM engine changelog

## 0.5.17 (2026-11-23, D240)
- `linkedin_outreach.note`: the wordings Manish did not write are no longer DRAFT. His ruling on Q70 ("go ahead as you think is best"): the three wordings for leads, the two for recruiters and the defaults by account stand as built. Only the source line changed; nothing that is sent changes.

## 0.5.16 (2026-11-21, D237)
- New `linkedin_outreach.note`: the note on the invitation is fixed wording filled in by code (sender, their current title, the field, the person's first name, the company). No model writes it, so it makes no claim about the company. Manish's ruling after reading the 0.5.15 notes, which stated findings ("reviewers call the start steep"): the invitation only has to be accepted. The first wording is his; the others are DRAFT. Recruiters get wording that does not presume a shared field.
- The connection-note rule left `linkedin_outreach.rules`, and the note line left the template: the writer (a18-v3) and the reviewer (a13-v12) now handle the message and the follow-up only.

## 0.5.15 (2026-11-21, D236)
- `linkedin_outreach.rules`: the connection note no longer announces the brief. It says who the sender is and one specific thing they noticed about the company, and stops there; the brief is mentioned only in the message after the person accepts. Manish's ruling after reading the first live notes for Rillet and Mixpanel ("I wrote a short brief on..."). Checked in code as well (A18 `noteAnnouncesWork`, prompt a18-v2). The template's note line and description say the same.

## 0.5.14 (2026-11-20, D215)
- `lead_fallback_functions: [marketing, product]`: when nobody at a company holds a lead role by title (Rillet: "Marketing at Rillet", "Head of Product"), the most senior marketing person found is the lead, or failing that the most senior product person. Manish's ruling; picked in code.

## 0.5.13 (2026-11-20, V8 rerun)
- `linkedin_outreach.rules` after the first live run (Rillet): the reviewer rejected sound drafts on misread rules. "One follow-up only, never a second channel" is removed from the rules (it is how the product works, D211, not a property of a draft). The connection-note rule now says "no request: no call, meeting, referral or job ask" instead of "no ask". New rule for recruiters: the ask is about the hiring process or who owns the role (KB §Q12 Who to contact 4, grade C). All still DRAFT.

## 0.5.12 (2026-11-20, D211)
- New `linkedin_outreach` block for contacts found on LinkedIn with no email (no Apollo, D208): a connection note of at most 200 characters, a message of under 400 characters once the person accepts (the brief link is added by code), and one follow-up. Rules restate KB §Q12; the connection-note rule is an inference marked "DRAFT: needs expert input". Every item is DRAFT until reviewed. The 200-character note limit is LinkedIn's free-account limit from vendor help pages, not verified against LinkedIn's own page.
- New template `templates/linkedin_note_then_message.md` (DRAFT).

## 0.5.11 (2026-10-29, D201)
- `no_internal_claims` is no longer blocking. Inferences about a company's internals are allowed when marked as inference with a "How I got here:" line naming the claims and the logic; no invented internal numbers; pricing levels stay a question (D110).
- Checklist items carry `blocking` (default true). The critic grades each reason blocking or minor; code passes a brief with no blocking reasons and a score of 6 or more. Minor reasons become notes for the user.

## 0.5.10 (2026-10-28)
- Research reads the public LinkedIn profiles and recent posts of 2 to 15 people who shape the role (playbook Part 3
  R8, D190, superseding D15). A post is an observed claim about what the person said; a company problem drawn from
  posts needs a second source type. R1's "never personal LinkedIn profiles" removed.

## 0.5.9 (2026-10-28)
- Research reads the company's assets and its ad copy (playbook Part 3 R6, D188): new research rules and problem
  playbook sources (company_assets, ad_library_copy). Ads come from the LinkedIn, Google and Meta ad libraries through
  Apify; what an ad says is observed, its reach or spend never stated.
- Union with the Courageous Careers guide on shared steps (Part 3 R7): product and feature pages and docs join the read
  order; team size only from company pages, filings or press; industry trends only as dated why-now context.
- Not wired yet: research still uses web search only. The Apify ad-library and page-fetch tools come with the research
  collectors (tool selection next).

## 0.5.8 (2026-10-28)
- Manish's rulings on the checklist (D186):
  - Every brief gets a "first 90 days" section (next_90_days, 100 words or less): days 1-30, 31-60, 61-90, tied to
    the hypotheses and the asset (KB §Q8's optional 30/60/90). New checklist item ninety_days at every level;
    no_plans now bans SWOT, full GTM plans and any standalone 30-60-90. Supersedes D111 in part.
  - test_and_metric: the metric is a business outcome the role moves, not an activity count. pipeline_metric stays
    demand gen only.
  - alternatives: each positioning point is backed by cited claims, or goes in the hypotheses table.
  - New research rule: capture what buyers use instead (named competitors, comparison pages, review text naming a
    tool the buyer switched from), each as its own claim.

## 0.5.7 (2026-10-28)
- One proof-of-work checklist for the brief writer and the critic (D185). `assignment_critic_rules` items now carry an
  id, a `how` line for the writer and optional `templates`. The writer is told every item that applies to its template
  and how to meet it; the critic checks the same items and knows which brief type it is reviewing. Fixes the drift found
  in V8: 4 critic rules the writer was never told (segment and buyer, alternatives, committed choice, pipeline metric).
- Split so level- and lane-specific parts reach only the matching brief: no_plans and director_priorities (Director
  template only); test_and_metric and pipeline_metric (demand gen template only). alternatives now says it applies
  where the brief makes positioning points. The how lines are new: DRAFT, needs Manish's review.

## 0.5.6 (2026-10-24)
- Q16 role-title matching (Manish, 2026-10-24): new `prefilter.lane_title_words`. Product marketing: "product marketing",
  "pmm". Demand gen: "demand generation", "demand gen", "account-based marketing", "abm". "growth marketing" left out
  (D109). Title phrases now match whole words only (code), so "intern" no longer matches "Internal".
- Never product or non-marketing roles: product manager, product owner, marketing operations, sales development, business
  development representative, SDR and BDR join the default role-family exclusions. The roles stage no longer falls back
  to other roles when nothing matches the user's focus (Q54).

## 0.5.5 (2026-10-20)
- Email rules from R5 are now also checked in code (D157): subject of 2 to 6 words, no numbers in the subject, and plain
  text only (no links, HTML, Markdown links or images, or emoji in what the writer drafts). A failing draft is rewritten.

## 0.5.4 (2026-10-20)
- Manish approved the last 5 open values as they stand: role score cut-offs, follow-up spacing (5 and 10 business days),
  follow-up length (100 words), no CV format rules, no excluded sub-industries. All checklist items are now reviewed.
  Values are still uncalibrated starting points (D25), marked as accepted in engine.yaml.

## 0.5.3 (2026-10-20)
- Manish approved the customer's-own-words assignment check and the 4 core skills (including the inferred cv_terms) on the
  checklist: draft: false. Open values still unreviewed: role score cut-offs, follow-up spacing and length, CV format,
  sub-industries.

## 0.5.2 (2026-10-20)
- No opt-out line (Manish, Q53, D154): the email check "Every email carries an opt-out line" and {{opt_out_line}} in the
  outreach templates are removed; code no longer appends the line. Recruiter and the first email check approved.

## 0.5.1 (2026-10-20) DRAFT, founder-reviewed except 3 items
- Manish re-checked the 20 items changed or added in 0.5.0 and approved them all: they now carry draft: false (45 in all).
- Fix: 0.5.0 marked the first email check ("Under 100 words by email...") as reviewed by mistake; his verdict on it is
  "needs change", so it is back to draft (0.5.0 had 25 reviewed items, not 26).
  Placeholder weights he approved (signals, role criteria, company score cut-offs) are marked "accepted as a starting value".
- Still draft on the release checklist: Recruiter and the first email check (his notes are applied through new items; they
  need a re-tick) and the opt-out line (Q53).

## 0.5.0 (2026-10-20) DRAFT, founder-reviewed in part
- Manish's review (checklist /admin/engines/review, D149): 26 items approved and unchanged now carry draft: false. The 5
  approved signals stay draft because their weights were rescaled when funding moved to +3; they need a re-tick.
- Founder rulings (playbook Part 3, D150) and decisions (D151):
  - visible_pmm_gaps and research rules: also read the company's own social posts and review text (never personal LinkedIn profiles).
  - funding_round: +3 (weight 0.214), window from the round to 9 months, strong on its own. Positive weights rescaled to a total of 14 points.
  - Layoffs scored by type instead of a flat -3: layoff_cost_cut (-3), layoff_distress (-4), layoff_consolidation (-1),
    layoff_reason_unknown (-1), hiring_freeze_all_roles (-2). A layoff limited to one non-marketing function, a pivot or a
    partial freeze is not a negative signal. Weights are PLACEHOLDERS.
  - Stakeholders: Marketing Recruiter and GTM Recruiter (priority 5) rank above a general recruiter (6).
  - Email checks from the cold-email research (sales-email proxy): subject of 2 to 6 words with no numbers; open on the dated
    observation; plain text only; concrete ask after applying, interest question when delivering the brief.
  - One trusted link may be the brief, a portfolio or a one-pager.
- Not changed: the opt-out line (SPEC 15), pending Q53.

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
