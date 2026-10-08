// Stage 6: stakeholders (SPEC 4.1, 15; D17, D20). Apollo search is free; enrichment costs credits, so it runs in
// small batches and only for people that pass collision control.
import { A11StakeholderMapper, runAgent, stakeholdersFor, type AgentContext, type AgentResult } from "@app/agents";
import { CYCLE_CAPS, pickContacts, type ContactCandidate, type TouchInfo } from "@app/core";
import type { ApolloAdapter, EnrichedContact } from "@app/integrations/apollo";
import type { CompanyStage } from "@app/schemas";

export interface StakeholderDeps {
  apollo: Pick<ApolloAdapter, "searchPeople" | "enrich">;
  touches(apolloId: string): Promise<TouchInfo>;
  suppressed(email: string): Promise<boolean>;
}

export interface StakeholderResult {
  contacts: (EnrichedContact & { map_title: string; priority: number; reason: string })[];
  blocked: { apollo_id: string; reason: string }[];
  noContactAvailable: boolean;
  runs: AgentResult<unknown>[];
}

export async function mapStakeholders(
  actx: AgentContext,
  deps: StakeholderDeps,
  input: { company: { name: string; domain: string; size: string | null; stage?: CompanyStage | null }; lanes?: string[]; cycleContactsRemaining: number; now: Date },
): Promise<StakeholderResult> {
  const engine = actx.engine;
  const runs: AgentResult<unknown>[] = [];
  const max = Math.min(CYCLE_CAPS.contactsPerCompanyMax, input.cycleContactsRemaining);
  if (max <= 0) return { contacts: [], blocked: [], noContactAvailable: true, runs };

  // Stage- and lane-specific targets (D116); engines without them get the whole map, as before.
  const targets = stakeholdersFor(engine, { stage: input.company.stage, lanes: input.lanes });
  const people = await deps.apollo.searchPeople({ domain: input.company.domain, titles: targets.map((s) => s.title) }, actx.call);
  if (!people.length) return { contacts: [], blocked: [], noContactAvailable: true, runs };

  const ranked = await runAgent(A11StakeholderMapper, { company: { name: input.company.name, size: input.company.size }, people, targets }, actx);
  runs.push(ranked);
  const priority = new Map(targets.map((s) => [s.title, s.priority]));
  const order = [...ranked.output.ranked].sort((a, b) => (priority.get(a.map_title) ?? 99) - (priority.get(b.map_title) ?? 99));

  // Collision check before spending credits (people already contacted recently are skipped, next title is used).
  const blocked: StakeholderResult["blocked"] = [];
  const touchCache = new Map<string, TouchInfo>();
  const eligible = [];
  for (const r of order) {
    const t = await deps.touches(r.apollo_id);
    touchCache.set(r.apollo_id, t);
    const pre = pickContacts([{ id: r.apollo_id, title: r.map_title, priority: priority.get(r.map_title) ?? 99, email: "x@pending", emailVerified: true }], () => t, () => false, {
      min: 0, max: 1, now: input.now, functionHeadPriorityMax: 2,
    });
    if (pre.picked.length) eligible.push(r);
    else blocked.push({ apollo_id: r.apollo_id, reason: pre.blocked[0]?.reason ?? "blocked" });
  }

  // D119: with one_lead_plus_recruiter, pick at most one lead (hiring-manager path) and then at most one recruiter,
  // enriching only as many people as each slot needs; otherwise the top-ranked people up to the cap.
  const roleOf = new Map(targets.map((s) => [s.title, s.role]));
  const groups = engine.contact_mix === "one_lead_plus_recruiter"
    ? [
        { list: eligible.filter((r) => roleOf.get(r.map_title) !== "recruiter"), max: 1 },
        { list: eligible.filter((r) => roleOf.get(r.map_title) === "recruiter"), max: 1 },
      ]
    : [{ list: eligible, max }];

  const picked: StakeholderResult["contacts"] = [];
  for (const g of groups) {
    const groupMax = Math.min(g.max, max - picked.length);
    let got = 0;
    for (let i = 0; i < g.list.length && got < groupMax; i += groupMax) {
      const batch = g.list.slice(i, i + groupMax);
      const enriched = await deps.apollo.enrich(batch.map((b) => b.apollo_id), actx.call);
      const byId = new Map(enriched.map((e) => [e.apollo_id, e]));
      const candidates: ContactCandidate[] = batch.map((b) => {
        const e = byId.get(b.apollo_id);
        return { id: b.apollo_id, title: b.map_title, priority: priority.get(b.map_title) ?? 99, email: e?.email ?? null, emailVerified: e?.email_status === "verified" };
      });
      const sup = new Set<string>();
      for (const c of candidates) if (c.email && (await deps.suppressed(c.email.toLowerCase()))) sup.add(c.email.toLowerCase());
      const res = pickContacts(candidates, (id) => touchCache.get(id)!, (email) => sup.has(email), {
        min: CYCLE_CAPS.contactsPerCompanyMin, max: groupMax - got, now: input.now, functionHeadPriorityMax: 2,
      });
      for (const b of res.blocked) blocked.push({ apollo_id: b.candidate.id, reason: b.reason });
      for (const p of res.picked) {
        const e = byId.get(p.id)!;
        const r = batch.find((x) => x.apollo_id === p.id)!;
        picked.push({ ...e, map_title: r.map_title, priority: p.priority, reason: r.reason });
        got++;
      }
    }
  }
  return { contacts: picked, blocked, noContactAvailable: picked.length === 0, runs };
}
