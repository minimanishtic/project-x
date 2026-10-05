// Generates the BD eval set (DRAFT synthetic profiles, fictional people and companies) from the Product set's
// structure. Facts are recomputed with withFacts. Run from the repo root: pnpm exec tsx scripts/gen-bd-evals.ts
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { withFacts } from "../packages/core/src/cvfacts";

const P = join(process.cwd(), "engines");
const people = [
  ["Arjun Mehta", "Business Development Manager", ["partnerships", "fintech"], "Signed 12 channel partners in 18 months, adding $1.4M in annual pipeline.", "Built the partner onboarding playbook used by a team of 4."],
  ["Dana Brooks", "Head of Partnerships", ["saas", "devtools"], "Grew partner-sourced revenue from 8% to 21% of new bookings in two years.", "Negotiated 3 integration partnerships with platform vendors."],
  ["Kavya Rao", "Senior BD Manager", ["healthtech"], "Opened 9 hospital-network accounts across 3 states in one year.", "Ran a pilot program with 2 payer partners that converted to paid contracts."],
  ["Marcus Lee", "Business Development Lead", ["logistics", "marketplace"], "Added 140 carrier partners to the marketplace in 10 months.", "Cut partner activation time from 21 days to 9 days."],
  ["Neha Kapoor", "Strategic Partnerships Manager", ["edtech"], "Closed 6 university partnerships worth $900K in first-year value.", "Set up quarterly business reviews with the top 10 partners."],
  ["Owen Carter", "BD Director", ["cybersecurity", "saas"], "Built the reseller channel from zero to 35 resellers across 2 regions.", "Led a team of 6 BD managers."],
  ["Priya Nair", "Alliances Manager", ["cloud", "saas"], "Co-sold with 2 cloud marketplaces, sourcing $2.1M in pipeline.", "Launched 4 joint solutions with technology partners."],
  ["Rahul Verma", "Business Development Manager", ["payments", "fintech"], "Signed 18 merchant aggregators, growing processed volume by 34%.", "Owned 22 partner accounts end to end."],
  ["Sara Kim", "Partnerships Lead", ["consumer", "media"], "Closed 5 distribution deals reaching 3M new users.", "Ran 11 co-marketing campaigns with partners in one year."],
  ["Vikram Iyer", "Senior Manager, Business Development", ["enterprise", "saas"], "Grew enterprise pipeline from strategic partners by 2.5x in 18 months.", "Managed 30 active partner relationships."],
] as const;

for (let i = 0; i < 10; i++) {
  const src = JSON.parse(readFileSync(`${P}/product/evals/v1/p${String(i + 1).padStart(2, "0")}.json`, "utf8"));
  const [name, headline, industries, win1, win2] = people[i]!;
  const cv = {
    ...src.cv,
    name,
    headline,
    industries,
    skills: ["Partnerships", "Business development", "Negotiation", "Pipeline management"],
    roles: [
      { ...src.cv.roles[0], employer: "Example Growth Co", title: headline, bullets: [
        { id: "r1-b1", text: win1, category: "business_development", metrics: [], ats_keywords: ["partnerships"], weight: 0.9 },
        { id: "r1-b2", text: win2, category: "team_leadership", metrics: [], ats_keywords: ["partners"], weight: 0.6 },
      ] },
      { ...src.cv.roles[1], employer: "Example Earlier Co", title: "Business Development Associate", bullets: [
        { id: "r2-b1", text: "Qualified inbound partner leads and handed 40 to account executives in one year.", category: "business_development", metrics: [], ats_keywords: ["lead qualification"], weight: 0.7 },
      ] },
    ],
  };
  const out = {
    id: `b${String(i + 1).padStart(2, "0")}`,
    draft: true,
    note: "DRAFT: synthetic BD profile for pipeline checks, needs founder review or replacement",
    cv: withFacts(cv),
    preferences: { ...src.preferences, target_lanes: ["business_development", "partnerships"], role_families_out: ["Product Manager"], industries_in: [...industries] },
    expected: { ...src.expected },
  };
  writeFileSync(`${P}/bd/evals/v1/${out.id}.json`, JSON.stringify(out, null, 1) + "\n");
}
console.log("wrote 10");
