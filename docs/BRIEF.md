# BRIEF: current direction
Updated 2026-10-07 from Manish's strategy sessions in claude.ai; proof-of-work length per engine added 2026-10-08 on Manish's instruction (Q38); segments, engine gate and segment-test inputs updated 2026-10-14 on Manish's instruction (D131, D132, D134); BD proof-of-work length and page wording 2026-10-14 (D141, D142); PMM only, BD deferred 2026-10-19 on Manish's instruction (D143); LinkedIn data allowed 2026-10-28 on Manish's instruction (D190); users in any country, no location limit 2026-11-20 on Manish's instruction (D209, D210). This is the source of truth for direction. Claude Code edits it only when Manish says so or a handoff block lists a change.

## Product
An operating system for a targeted job search. The user picks about 15 target companies in their function and industry instead of mass-applying. The product does about 70% of the work: researches each company from public data, finds problems and opportunities, drafts a proof of work whose length is set per engine (PMM: an 800 to 1,000 word brief plus a short note; product: one page), identifies stakeholders, drafts outreach, follow-ups, connection notes and post ideas, and replaces companies that drop out so 15 stay active. The user keeps the last 30%: judgment, edits and sending.
We sell the quality and completeness of the effort. We never promise replies, interviews or offers.

## User
Experienced professionals (manager to director) in B2B SaaS, in any country, who are laid off or 3+ months into a search. Each one buys for their own search; the product is not sold to businesses.

## Launch segment
Product marketing / demand gen, US B2B SaaS, manager to director. v1 runs on the research playbook (docs/research/pmm-playbook-research.md), decided 2026-10-12 (D134). Expert answers tune the engine after launch; they are not a launch gate. The only gate on a live run is Manish's yes on the cost.

One landing page with the button "Start for $99/month", which goes to checkout.

Other functions, starting with business development / partnerships, are added only after the PMM offer shows early product-market fit (D143). The BD research (docs/research/bd-playbook-research.md, 2026-10-14) and the BD rulings (D141 proof of work, D142 page wording) are kept for that point.

The founder has no B2B function experience (his BD background is B2C edtech), so engine content comes only from cited research and expert answers, reviewed by Manish. The BD/category (B2C) and product management engines stay draft and hidden.

## Price
$99/month subscription through Razorpay. Recurring charges on US cards are untested; Manish has deferred this.

## Planned features (from the 2026-10-05 sessions; not yet specced or approved for build)
Rolling replacement so 15 companies stay active. Status and next action per company. Weekly scoreboard of what the user controls (companies researched, people mapped, messages sent, follow-ups due). Connection-note and post-idea drafts per company (drafts only; the user posts).

## Out of scope for now
LinkedIn DM or connection automation inside the product (LinkedIn data for research and outreach is allowed, D190). India pricing. Other functions, including business development, until PMM shows early product-market fit (D143). Any promise of outcomes.

## Research
docs/research/ holds the niche report (2026-10-05), the PMM playbook research (2026-10-06), the BD playbook research (2026-10-14, parked by D143), and expert answers in docs/research/interviews/ as they arrive.
