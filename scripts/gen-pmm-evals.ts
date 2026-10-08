// Generates the PMM eval set (DRAFT synthetic profiles: fictional people and companies, US only) covering the levels
// and families in docs/research/pmm-playbook-research.md (Q1 families, Q3 levels, Q10 demand gen and growth).
// Test data, not practitioner knowledge. Real profiles wait on a consented practitioner CV (QUESTIONS Q21).
// Run from the repo root: pnpm exec tsx scripts/gen-pmm-evals.ts
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { withFacts } from "../packages/core/src/cvfacts";

const P = join(process.cwd(), "engines");
type Spec = { name: string; headline: string; lane: "product_marketing" | "demand_generation"; seniority: string[]; years: number; industries: string[]; stages: string[]; wins: [string, string, string]; note: string };
const people: Spec[] = [
  { name: "Avery Cole", headline: "Product Marketing Manager", lane: "product_marketing", seniority: ["senior_ic"], years: 6, industries: ["devtools"], stages: ["series_b", "series_c"], note: "KB Q3 PMM level; Q1 family 1 core",
    wins: ["Led messaging for 3 product launches, lifting trial-to-paid conversion from 4.1% to 5.6%.", "Built a sales enablement kit used by 40 account executives.", "Ran 12 customer interviews to rewrite the positioning for the observability product line."] },
  { name: "Jordan Pike", headline: "Senior Product Marketing Manager", lane: "product_marketing", seniority: ["senior_ic", "senior_manager"], years: 8, industries: ["security"], stages: ["series_c", "growth"], note: "KB Q3 Senior; Q1 family 5 segment",
    wins: ["Owned positioning for the mid-market segment, growing segment pipeline by 32% in 4 quarters.", "Influenced the roadmap for 2 features through a 30-account win/loss program.", "Mentored 2 product marketing managers."] },
  { name: "Riley Shah", headline: "Director of Product Marketing", lane: "product_marketing", seniority: ["director", "head"], years: 12, industries: ["fintech"], stages: ["growth", "public"], note: "KB Q3 Director",
    wins: ["Built a product marketing team from 1 to 6 people.", "Repositioned the company narrative for an enterprise move; win rate rose from 18% to 24%.", "Partnered with the CRO on a pricing and packaging change across 3 plans."] },
  { name: "Morgan Lee", headline: "Technical Product Marketing Manager", lane: "product_marketing", seniority: ["senior_ic"], years: 7, industries: ["data infrastructure"], stages: ["series_b", "series_c"], note: "KB Q1 family 3 technical; SE feeder",
    wins: ["Moved from solutions engineer to product marketing after 4 years in pre-sales.", "Published 9 reference architectures used in 60% of enterprise deals.", "Built a demo environment for the Kubernetes integration launch."] },
  { name: "Casey Ortiz", headline: "Demand Generation Manager", lane: "demand_generation", seniority: ["senior_ic"], years: 6, industries: ["martech"], stages: ["series_a", "series_b"], note: "KB Q10 DG IC",
    wins: ["Managed a $1.2M annual paid budget and grew sourced pipeline 41% year over year.", "Ran 25 landing-page experiments; 6 shipped as winners.", "Rebuilt lead scoring with sales, cutting time to first touch from 3 days to 1 day."] },
  { name: "Taylor Brooks", headline: "Senior Demand Generation Manager", lane: "demand_generation", seniority: ["senior_ic", "senior_manager"], years: 8, industries: ["hr tech"], stages: ["series_c", "growth"], note: "KB Q10 DG Senior",
    wins: ["Committed to $9M of marketing-sourced pipeline and delivered $10.4M.", "Launched an account-based program for 200 enterprise accounts.", "Moved budget from paid social to partner webinars, lowering cost per opportunity by 22%."] },
  { name: "Quinn Rivera", headline: "Head of Growth Marketing", lane: "demand_generation", seniority: ["head", "director"], years: 13, industries: ["collaboration software"], stages: ["growth", "public"], note: "KB Q10 DG Head",
    wins: ["Owned a $6M annual growth budget and reported pipeline to the board each quarter.", "Built a growth team of 8 across paid, lifecycle and web.", "Introduced holdout tests that showed one channel added no incremental pipeline."] },
  { name: "Drew Patel", headline: "Founding Product Marketing Manager", lane: "product_marketing", seniority: ["senior_ic", "manager"], years: 7, industries: ["ai developer tools"], stages: ["seed", "series_a"], note: "KB Q1 family 2 founding",
    wins: ["Stood up product marketing as the first hire: ICP, positioning and the first 4 launches.", "Wrote the sales narrative used in the company's first 50 enterprise calls.", "Launched a self-serve plan that reached 3,000 sign-ups in 8 weeks."] },
  { name: "Sam Okafor", headline: "Sales Product Marketing Manager", lane: "product_marketing", seniority: ["senior_ic"], years: 6, industries: ["revenue software"], stages: ["series_c", "growth"], note: "KB Q1 family 7 sales-facing",
    wins: ["Built 14 battlecards and a competitive talk track adopted by 120 sellers.", "Ran quarterly win/loss reviews across 45 deals.", "Cut new-seller ramp time from 5 months to 4 months with a launch readiness program."] },
  { name: "Jamie Chen", headline: "Product Marketing Manager", lane: "product_marketing", seniority: ["senior_ic"], years: 5, industries: ["vertical saas"], stages: ["series_b"], note: "KB Q2 move: content to PMM",
    wins: ["Moved from content marketing to product marketing after 3 years writing for the same product.", "Led the launch of a healthcare module adopted by 80 customers in 2 quarters.", "Rewrote the pricing page copy, testing 2 versions over 6 weeks."] },
];

const src = JSON.parse(readFileSync(join(P, "product", "evals", "v1", "p01.json"), "utf8"));
people.forEach((s, i) => {
  const id = `m${String(i + 1).padStart(2, "0")}`;
  const cat = s.lane === "demand_generation" ? "growth" : "marketing_gtm";
  const cv = withFacts({
    ...src.cv,
    name: s.name,
    headline: s.headline,
    industries: s.industries,
    years_experience: s.years,
    skills: s.lane === "demand_generation" ? ["Demand generation", "Paid acquisition", "Experimentation", "Attribution"] : ["Positioning", "Messaging", "Launches", "Sales enablement"],
    roles: [
      { ...src.cv.roles[0], employer: "Example Cloud Co", title: s.headline, bullets: s.wins.map((t, k) => ({ id: `r1-b${k + 1}`, text: t, category: k === 2 ? "team_leadership" : cat, metrics: [], ats_keywords: [s.lane.replace("_", " ")], weight: 0.9 - k * 0.1 })) },
      { ...src.cv.roles[1], employer: "Example Earlier Co", title: s.lane === "demand_generation" ? "Marketing Manager" : "Product Marketing Associate", bullets: [{ id: "r2-b1", text: "Supported 6 launches across email, web and events in one year.", category: "marketing_gtm", metrics: [], ats_keywords: ["launches"], weight: 0.6 }] },
    ],
  });
  const out = {
    id,
    draft: true,
    note: `DRAFT: synthetic US B2B SaaS profile (${s.note}), fictional; needs expert review or a consented practitioner CV (Q21)`,
    cv,
    preferences: {
      target_markets: ["US"],
      locations: { preferred: ["Remote - US"], relocation_ok: [], excluded_onsite: [] },
      remote: "any",
      seniority_levels: s.seniority,
      min_years_required: 5,
      company_stages: s.stages,
      industries_in: s.industries,
      industries_out: [],
      role_families_out: [],
      target_lanes: [s.lane],
      salary_floor: null,
      notes: "",
    },
    expected: { markets: ["US"], excluded_industries: [], stages: s.stages, min_companies: 10 },
  };
  writeFileSync(join(P, "pmm", "evals", "v1", `${id}.json`), JSON.stringify(out, null, 1) + "\n");
});
console.log(`wrote ${people.length}`);
