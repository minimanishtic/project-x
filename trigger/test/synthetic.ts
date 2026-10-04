// Synthetic test data (fictional people and companies; never real user data).
import { toCanonicalCv, type A1Output } from "@app/agents";
import type { CompanyCandidate, CompiledFilters } from "@app/schemas";

export const A1_SYNTHETIC: A1Output = {
  name: "Asha Rao",
  headline: "Senior Product Manager",
  summary: null,
  location: "Bengaluru",
  roles: [
    {
      employer: "Example Payments Pvt Ltd",
      title: "Senior Product Manager",
      start: "2021-03",
      end: "present",
      location: "Bengaluru",
      bullets: [
        { text: "Led checkout redesign that lifted conversion by 18% across 2.4M monthly users.", category: "product", ats_keywords: ["checkout", "conversion"], weight: 0.9 },
        { text: "Built a merchant onboarding flow that cut time to first transaction from 9 days to 3 days.", category: "zero_to_one", ats_keywords: ["onboarding"], weight: 0.9 },
        { text: "Managed a team of 6 product managers and 2 designers.", category: "team_leadership", ats_keywords: ["team"], weight: 0.6 },
      ],
    },
    {
      employer: "Example Retail Tech",
      title: "Product Manager",
      start: "2017-06",
      end: "2021-02",
      location: "Mumbai",
      bullets: [
        { text: "Launched a loyalty program that reached 400k members in 12 months.", category: "growth", ats_keywords: ["loyalty"], weight: 0.9 },
        { text: "Reduced refund handling cost by 30% through self-serve returns.", category: "ops", ats_keywords: ["returns"], weight: 0.8 },
      ],
    },
  ],
  education: [{ institution: "Example Institute of Management", qualification: "MBA", year: "2017" }],
  skills: ["Product strategy", "Experimentation", "SQL"],
  awards: [],
  industries: ["payments", "retail"],
  seniority: "senior_ic",
  years_experience: 9,
};
export const SYNTHETIC_CV = toCanonicalCv(A1_SYNTHETIC);

export const FILTERS: CompiledFilters = {
  markets: ["IN"],
  stages: ["series_a", "series_b", "series_c"],
  excluded_industries: ["Gambling", "iGaming"],
  excluded_role_families: ["Recruiter"],
  excluded_onsite_cities: ["Delhi"],
  remote: "remote_or_hybrid",
  seniority_levels: ["senior_ic", "manager", "senior_manager"],
  allow_c_level: false,
  min_years_required: 6,
  target_lanes: ["product", "fintech"],
  criteria_weights: { product_surface_depth: 0.2, domain_overlap: 0.2, stage_fit: 0.15, hiring_signal_strength: 0.3, problem_likelihood: 0.15 },
  applied: [],
};

export function company(i: number, o: Partial<CompanyCandidate> = {}): CompanyCandidate {
  return {
    name: `Example Co ${i}`,
    domain: `example-co-${i}.test`,
    stage: "series_b",
    industry: i % 2 ? "fintech payments" : "logistics",
    hq_country: "IN",
    markets: ["IN"],
    size: "51-200",
    careers_url: `https://example-co-${i}.test/careers`,
    description: "B2B software",
    product_surface_urls: [`https://example-co-${i}.test`],
    discovery_source: "https://news.example.test/funding",
    ...o,
  };
}
