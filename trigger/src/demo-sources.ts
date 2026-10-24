// Local demo stand-ins for job boards and Apollo (LLM_MODE=demo, APP_ENV=local only), so the browser e2e and local
// demos run without APIFY_TOKEN or APOLLO_API_KEY. Every value is marked demo.
import type { JobPosting } from "@app/integrations/jobs";
import type { RoleSources } from "./stages/roles";
import type { StakeholderDeps } from "./stages/stakeholders";

const job = (company: string): JobPosting => ({
  source: "greenhouse", source_job_id: `${company}-demo-1`, title: "Senior Product Marketing Manager", company, url: `https://jobs.example/${encodeURIComponent(company)}/demo-1`,
  location: "Remote", country: "US", remote: true, posted_at: new Date().toISOString(), description: "[DEMO] Own positioning, launches and sales enablement. 8+ years of experience.",
});

export const demoSources: RoleSources = {
  ats: { jobs: async (_p: string, _s: string, company: string) => [job(company)] } as never,
  careers: { read: async () => ({ html: '<a href="https://jobs.lever.co/demo">Jobs</a>', jobs: [] }) } as never,
  apify: { search: async () => [] } as never,
};

export const demoApollo: StakeholderDeps["apollo"] = {
  searchPeople: async ({ domain }) => [
    { apollo_id: `${domain}-vp`, first_name: "Vee", title: "VP Product" },
    { apollo_id: `${domain}-head`, first_name: "Hal", title: "Head of Product" },
  ],
  enrich: async (ids) => ids.map((id) => ({ apollo_id: id, name: `Demo ${id.split("-").at(-1)}`, title: "VP Product", email: `${id.replace(/[^a-z0-9]/gi, "")}@example.com`, email_status: "verified" as const })),
};
