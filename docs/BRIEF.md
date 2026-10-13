# BRIEF: current direction
Updated 2026-10-07 from Manish's strategy sessions in claude.ai; proof-of-work length per engine added 2026-10-08 on Manish's instruction (Q38); segments, engine gate and segment-test inputs updated 2026-10-14 on Manish's instruction (D131, D132, D134); BD proof-of-work length and page wording 2026-10-14 (D141, D142). This is the source of truth for direction. Claude Code edits it only when Manish says so or a handoff block lists a change.

## Product
An operating system for a targeted job search. The user picks about 15 target companies in their function and industry instead of mass-applying. The product does about 70% of the work: researches each company from public data, finds problems and opportunities, drafts a proof of work whose length is set per engine (PMM: an 800 to 1,000 word brief plus a short note; BD: one page of about 450 words, with a longer brief only after a reply; product: one page), identifies stakeholders, drafts outreach, follow-ups, connection notes and post ideas, and replaces companies that drop out so 15 stay active. The user keeps the last 30%: judgment, edits and sending.
We sell the quality and completeness of the effort. We never promise replies, interviews or offers.

## User
Experienced professionals (manager to director) in US B2B SaaS who are laid off or 3+ months into a search.

## Segments under test
| Segment | Playbook status |
|---|---|
| Product marketing / demand gen, US B2B SaaS | v1 runs on the research playbook (docs/research/pmm-playbook-research.md), decided 2026-10-12 (D134). Expert answers tune the engine after launch; they are not a launch gate. The only gate on a live run is Manish's yes on the cost. |
| Business development, US B2B SaaS: business development leaders (manager to director), partnerships included; not BDR/SDR | Engine (engines/bd/, same structure as engines/pmm/) is built from the BD playbook research (docs/research/bd-playbook-research.md, 2026-10-14) once Manish adds his review notes. Page headline: "For business development and partnerships leaders in B2B SaaS"; the subhead names Manager to Head of and says it is not for BDR/SDR or quota-carrying AE roles (D142). The BD page launches complete, like the PMM page, once the research is in the repo, the engine is built and a BD fixture run passes (D131, D132). |

The founder has no B2B function experience (his BD background is B2C edtech), so engine content comes only from cited research and expert answers, reviewed by Manish. The BD/category (B2C) and product management engines stay draft and hidden.

## Price
$99/month subscription through Razorpay. Recurring charges on US cards are untested; Manish has deferred this.

## Choosing the segment (proposed, not yet confirmed by Manish)
Pitch both with the same price, offer, page template and outreach script; only the segment wording changes. Each page states the level (manager to director) and shows the same button, "Start for $99/month", which goes to checkout. The subscription records which page the buyer came from. Inputs for the decision: payments and button clicks per page (D131). Contact the same number of US B2B SaaS job seekers per segment per day. Primary metric: paid seats per 100 people contacted. Tiebreaker: free-sample requests. Both go live the same day; decide after 7 selling days. The winner needs at least 3 paid seats and 2 more than the other. If both are under 3, sell another week. Drop the loser.

## Planned features (from the 2026-10-05 sessions; not yet specced or approved for build)
Rolling replacement so 15 companies stay active. Status and next action per company. Weekly scoreboard of what the user controls (companies researched, people mapped, messages sent, follow-ups due). Connection-note and post-idea drafts per company (drafts only; the user posts).

## Out of scope for now
LinkedIn automation or scraping inside the product. India pricing. Other functions. Any promise of outcomes.

## Research
docs/research/ holds the niche report (2026-10-05), the PMM playbook research (2026-10-06), and expert answers in docs/research/interviews/ as they arrive.
