// Stage 6 without Apollo (D208, D211): contacts are the people research found on LinkedIn (name, title, profile link).
// The model only ranks them against the engine's stakeholder map (A11); picking, the lead-plus-recruiter rule,
// collision control and the do-not-contact check are code. No enrichment and no email: the user writes to them on
// LinkedIn by hand.
import { A11StakeholderMapper, runAgent, stakeholdersFor, type AgentContext, type AgentResult } from "@app/agents";
import { CYCLE_CAPS, pickContacts, seniorityRank, type ContactCandidate, type TouchInfo } from "@app/core";
import type { CompanyStage } from "@app/schemas";

/**
 * Where contacts come from (D208): LinkedIn people from research unless CONTACTS_SOURCE is "apollo". Demo mode keeps
 * the Apollo stub, because the demo research path finds no people.
 */
export function contactSourceFor(setting: string | undefined, demo: boolean): "apollo" | "linkedin" {
  if (demo) return "apollo";
  return setting?.trim().toLowerCase() === "apollo" ? "apollo" : "linkedin";
}

/** A person saved in the contacts cache with source linkedin (persist.loadCompanyPeople). */
export interface LinkedInPerson {
  /** contacts.id */
  id: string;
  /** profileRef of the profile link: the key for touches and the do-not-contact list. */
  ref: string;
  name: string;
  title: string | null;
  linkedin_url: string;
}

export interface LinkedInContactDeps {
  touches(ref: string): Promise<TouchInfo>;
  suppressed(ref: string): Promise<boolean>;
}

export interface LinkedInContactResult {
  /** People messages are written for. title falls back to the matched role when LinkedIn gave none. */
  contacts: (Omit<LinkedInPerson, "title"> & { title: string; map_title: string; priority: number; reason: string; role: "lead" | "recruiter" })[];
  /** The other people found, shown to the user with their profile links only. Blocked people are left out. */
  others: LinkedInPerson[];
  blocked: { ref: string; reason: string }[];
  noContactAvailable: boolean;
  runs: AgentResult<unknown>[];
}

export async function mapLinkedInContacts(
  actx: AgentContext,
  deps: LinkedInContactDeps,
  input: { company: { name: string; size: string | null; stage?: CompanyStage | null }; lanes?: string[]; people: LinkedInPerson[]; cycleContactsRemaining: number; now: Date },
): Promise<LinkedInContactResult> {
  const engine = actx.engine;
  const runs: AgentResult<unknown>[] = [];
  const max = Math.min(CYCLE_CAPS.contactsPerCompanyMax, input.cycleContactsRemaining);
  if (max <= 0 || !input.people.length) return { contacts: [], others: [], blocked: [], noContactAvailable: true, runs };

  const targets = stakeholdersFor(engine, { stage: input.company.stage, lanes: input.lanes });
  const byRef = new Map(input.people.map((p) => [p.ref, p]));
  // A11's person id field is named apollo_id; it is an opaque id, here the profile key. The model gets a first name
  // and a title per person, never the full name or the link.
  const ranked = await runAgent(
    A11StakeholderMapper,
    { company: { name: input.company.name, size: input.company.size }, people: input.people.map((p) => ({ apollo_id: p.ref, first_name: p.name.split(" ")[0] ?? p.name, title: p.title })), targets },
    actx,
  );
  runs.push(ranked);
  const priority = new Map(targets.map((s) => [s.title, s.priority]));
  const roleOf = new Map(targets.map((s) => [s.title, s.role]));
  const order = ranked.output.ranked.filter((r) => byRef.has(r.apollo_id)).sort((a, b) => (priority.get(a.map_title) ?? 99) - (priority.get(b.map_title) ?? 99));

  // D215: nobody matched a lead role by title. The most senior marketing or product person (the engine's
  // lead_fallback_functions, in order) is the lead. Code, not the model.
  if (!order.some((r) => roleOf.get(r.map_title) !== "recruiter")) {
    const fallback = fallbackLead(input.people, engine.lead_fallback_functions, targets);
    if (fallback) {
      order.unshift({ apollo_id: fallback.person.ref, map_title: fallback.target.title, reason: `No one holds a lead role by title here; this is the most senior ${fallback.fn} person found.` });
    }
  }

  const touches = new Map<string, TouchInfo>();
  const suppressed = new Set<string>();
  for (const r of order) {
    touches.set(r.apollo_id, await deps.touches(r.apollo_id));
    if (await deps.suppressed(r.apollo_id)) suppressed.add(r.apollo_id);
  }

  // D119: with one_lead_plus_recruiter, at most one lead and then at most one recruiter; otherwise the top people up to the cap.
  const groups = engine.contact_mix === "one_lead_plus_recruiter"
    ? [
        { list: order.filter((r) => roleOf.get(r.map_title) !== "recruiter"), max: 1 },
        { list: order.filter((r) => roleOf.get(r.map_title) === "recruiter"), max: 1 },
      ]
    : [{ list: order, max }];

  const contacts: LinkedInContactResult["contacts"] = [];
  const blocked: LinkedInContactResult["blocked"] = [];
  for (const g of groups) {
    const room = Math.min(g.max, max - contacts.length);
    if (room <= 0) continue;
    const candidates: ContactCandidate[] = g.list.map((r) => ({ id: r.apollo_id, title: r.map_title, priority: priority.get(r.map_title) ?? 99, email: null, emailVerified: false }));
    const res = pickContacts(candidates, (id) => touches.get(id)!, (id) => suppressed.has(id), { min: 0, max: room, now: input.now, functionHeadPriorityMax: 2, channel: "linkedin" });
    for (const b of res.blocked) blocked.push({ ref: b.candidate.id, reason: b.reason });
    for (const p of res.picked) {
      const person = byRef.get(p.id)!;
      const r = g.list.find((x) => x.apollo_id === p.id)!;
      contacts.push({ ...person, title: person.title ?? r.map_title, map_title: r.map_title, priority: p.priority, reason: r.reason, role: roleOf.get(r.map_title) === "recruiter" ? "recruiter" : "lead" });
    }
  }
  const taken = new Set([...contacts.map((c) => c.ref), ...blocked.map((b) => b.ref)]);
  return { contacts, others: input.people.filter((p) => !taken.has(p.ref)), blocked, noContactAvailable: contacts.length === 0, runs };
}

/**
 * D215: the most senior person whose headline names one of the functions (tried in order), and the lead target they
 * stand in for: the engine's first lead target for that function, else its first lead target. Recruiters are never
 * leads. Ties keep the order the people were found in (most senior first).
 */
export function fallbackLead(
  people: LinkedInPerson[],
  functions: string[],
  targets: { title: string; priority: number; role: "lead" | "recruiter" }[],
): { person: LinkedInPerson; fn: string; target: { title: string; priority: number } } | null {
  const leads = targets.filter((t) => t.role !== "recruiter");
  if (!leads.length) return null;
  const names = (title: string | null, fn: string) => new RegExp(`\\b${fn}\\b`, "i").test(title ?? "");
  const candidates = people.filter((p) => !/\b(recruit\w*|talent)\b/i.test(p.title ?? ""));
  for (const [i, fn] of functions.entries()) {
    const earlier = functions.slice(0, i);
    const pool = candidates.filter((p) => names(p.title, fn));
    if (!pool.length) continue;
    const person = pool.reduce((best, p) => (seniorityRank(p.title) < seniorityRank(best.title) ? p : best));
    // "Product Marketing" names marketing, an earlier function; a product target is one that names product only.
    const target = leads.find((t) => names(t.title, fn) && !earlier.some((e) => names(t.title, e))) ?? leads[0]!;
    return { person, fn, target: { title: target.title, priority: target.priority } };
  }
  return null;
}
