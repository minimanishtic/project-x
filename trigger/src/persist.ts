// Persistence for pipeline stages (server-side, secret key). The workflow calls these; agents never touch the DB.
import type { AgentResult } from "@app/agents";
import { profileRef } from "@app/core";
import type { Db } from "@app/integrations/db";
import type { CompanyCandidate, Json, VerifiedSignal } from "@app/schemas";
import type { ShortlistItem } from "./stages/shortlist";
import { must } from "@app/integrations/db";

function check(error: { message: string } | null, what: string): void {
  if (error) throw new Error(`${what}: ${error.message}`);
}

/** Global cache: one row per domain, refreshed facts on re-discovery. */
export async function upsertCompany(db: Db, c: CompanyCandidate): Promise<string> {
  const { data, error } = await db
    .from("companies")
    .upsert(
      {
        domain: c.domain.toLowerCase(),
        name: c.name,
        stage: c.stage,
        size: c.size,
        hq_country: c.hq_country,
        markets: c.markets,
        careers_url: c.careers_url,
      },
      { onConflict: "domain" },
    )
    .select("id")
    .single();
  check(error, "upsert company");
  return data!.id;
}

/** Inserts signals not already cached for this company (same type + source_url). */
export async function cacheSignals(db: Db, companyId: string, signals: VerifiedSignal[]): Promise<number> {
  if (!signals.length) return 0;
  const { data: existing, error } = await db.from("company_signals").select("type, source_url").eq("company_id", companyId);
  check(error, "read signals");
  const seen = new Set((existing ?? []).map((s) => `${s.type}|${s.source_url}`));
  const fresh = signals.filter((s) => !seen.has(`${s.type}|${s.source_url}`));
  if (!fresh.length) return 0;
  const { error: insErr } = await db.from("company_signals").insert(
    fresh.map((s) => ({
      company_id: companyId,
      type: s.type,
      value_json: { summary: s.summary, polarity: s.polarity },
      source_url: s.source_url,
      observed_at: s.observed_at,
      weight: s.weight,
    })),
  );
  check(insErr, "insert signals");
  return fresh.length;
}

export async function saveShortlist(db: Db, campaignId: string, items: ShortlistItem[]): Promise<{ userCompanyId: string; companyId: string }[]> {
  const out: { userCompanyId: string; companyId: string }[] = [];
  for (const item of items) {
    const companyId = await upsertCompany(db, item.company);
    await cacheSignals(db, companyId, item.signals);
    const { data, error } = await db
      .from("user_companies")
      .upsert(
        {
          campaign_id: campaignId,
          company_id: companyId,
          fit_score: item.fit.fit_score,
          fit_breakdown_json: item.fit as unknown as Json,
          why_you: item.whyYou,
          status: "proposed",
        },
        { onConflict: "campaign_id,company_id" },
      )
      .select("id")
      .single();
    check(error, "save shortlist row");
    out.push({ userCompanyId: data!.id, companyId });
  }
  return out;
}

/** agent_runs rows for every agent call in a stage (SPEC 11.5: prompt_version and engine_version on every output). */
export async function recordAgentRuns(
  db: Db,
  ctx: { userId: string; campaignId: string | null; engineVersionId: string | null; traceId: string | null },
  runs: AgentResult<unknown>[],
): Promise<void> {
  if (!runs.length) return;
  const { error } = await db.from("agent_runs").insert(
      runs.map((r) => ({
        user_id: ctx.userId,
        campaign_id: ctx.campaignId,
        agent: r.agent,
        prompt_version: r.promptVersion,
        engine_version_id: ctx.engineVersionId,
        input_hash: r.inputHash,
        output_json: r.output as Json,
        cost_usd: r.costUsd,
        critic_score: (r as { critic?: { score?: number } }).critic?.score ?? null,
        critic_passed_first: (r as { criticPassedFirst?: boolean }).criticPassedFirst ?? null,
        trace_id: ctx.traceId,
        web_searches: r.webSearches,
        search_errors: r.searchErrors ?? [],
        input_cut_chars: r.inputCutChars ?? 0,
      })),
  );
  check(error, "insert agent_runs");
}

/** Brief cache on the global companies row (SPEC 7, 14-day TTL). */
export async function loadCachedBrief(db: Db, companyId: string): Promise<{ brief: unknown; refreshedAt: string | null }> {
  const { data, error } = await db.from("companies").select("brief_json, brief_refreshed_at").eq("id", companyId).single();
  check(error, "read brief");
  return { brief: data!.brief_json, refreshedAt: data!.brief_refreshed_at };
}

export async function saveBrief(db: Db, companyId: string, brief: unknown, at: Date): Promise<void> {
  const { error } = await db.from("companies").update({ brief_json: brief as Json, brief_refreshed_at: at.toISOString() }).eq("id", companyId);
  check(error, "save brief");
}

/** Roles cache (SPEC 7): one row per dedup hash (ported Gods-i recipe). Returns role ids by hash. */
export async function cacheRoles(
  db: Db,
  companyId: string,
  jobs: { source: string; source_job_id: string | null; title: string; url: string; location: string | null; country: string | null; remote: boolean | null; posted_at: string | null; description: string; dedup_hash: string }[],
): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  if (!jobs.length) return ids;
  const { data, error } = await db
    .from("roles")
    .upsert(
      jobs.map((j) => ({
        company_id: companyId,
        title: j.title,
        url: j.url,
        location: j.location,
        country: j.country,
        remote: j.remote,
        posted_at: j.posted_at && !Number.isNaN(Date.parse(j.posted_at)) ? new Date(j.posted_at).toISOString() : null,
        source: j.source,
        source_job_id: j.source_job_id,
        dedup_hash: j.dedup_hash,
        raw_json: { description: j.description.slice(0, 20_000) },
      })),
      { onConflict: "dedup_hash" },
    )
    .select("id, dedup_hash");
  check(error, "cache roles");
  for (const r of data ?? []) ids.set(r.dedup_hash, r.id);
  return ids;
}

export async function saveAtsDetection(db: Db, companyId: string, provider: string, slug: string | null): Promise<void> {
  const { error } = await db.from("companies").update({ ats_provider: provider as never, ats_slug: slug }).eq("id", companyId);
  check(error, "save ats detection");
}

/** Apify daily run counter from the ledger (D26): counts today's live runs per source. */
export function dbRunCounter(db: Db) {
  return {
    async increment(source: string): Promise<number> {
      const since = new Date();
      since.setUTCHours(0, 0, 0, 0);
      const { count, error } = await db
        .from("usage_ledger")
        .select("id", { count: "exact", head: true })
        .eq("vendor", "apify")
        .eq("step", `run:${source}`)
        .gte("created_at", since.toISOString());
      check(error, "count apify runs");
      const { error: e2 } = await db.from("usage_ledger").insert({ vendor: "apify", step: `run:${source}`, units: 0, cost_usd: 0 });
      check(e2, "record apify run");
      return (count ?? 0) + 1;
    },
  };
}

export const CONTACT_CACHE_DAYS = 90; // SPEC 13

/** Contacts are a global cache keyed by the Apollo id (source_ref). Emails never leave the server before Gate 5. */
export async function upsertContact(
  db: Db,
  companyId: string,
  c: { apollo_id: string; name: string; title: string; email: string | null; email_status: string },
): Promise<string> {
  const existing = must(await db.from("contacts").select("id").eq("source", "apollo").eq("source_ref", c.apollo_id).maybeSingle(), "contacts read");
  const row = {
    company_id: companyId,
    name: c.name,
    title: c.title,
    email: c.email,
    email_status: c.email_status as "verified" | "unverified" | "unavailable",
    source: "apollo",
    source_ref: c.apollo_id,
    enriched_at: new Date().toISOString(),
  };
  if (existing) {
    const { error } = await db.from("contacts").update(row).eq("id", existing.id);
    check(error, "update contact");
    return existing.id;
  }
  const { data, error } = await db.from("contacts").insert(row).select("id").single();
  check(error, "insert contact");
  return data!.id;
}

export const PEOPLE_CACHE_DAYS = 30; // D199: the people list is reused for 30 days

export interface CompanyPerson {
  /** contacts.id */
  id: string;
  /** profileRef of the LinkedIn profile: the key for collision control and the do-not-contact list. */
  ref: string;
  name: string;
  title: string | null;
  linkedin_url: string;
}

/**
 * People research found at a company (D211): cached with the other contacts (server-only), keyed on the profile
 * link, with no email. Saving again refreshes the row and its date.
 */
export async function saveCompanyPeople(db: Db, companyId: string, people: { name: string; title: string | null; profile_url: string }[], now: Date): Promise<void> {
  for (const p of people) {
    const ref = profileRef(p.profile_url);
    const row = { company_id: companyId, name: p.name, title: p.title ?? "", source: "linkedin", source_ref: ref, linkedin_url: p.profile_url, enriched_at: now.toISOString() };
    const existing = must(await db.from("contacts").select("id").eq("source", "linkedin").eq("source_ref", ref).maybeSingle(), "contacts read");
    const { error } = existing ? await db.from("contacts").update(row).eq("id", existing.id) : await db.from("contacts").insert(row);
    check(error, "save company person");
  }
}

/** The people saved for a company within the last 30 days, in the order they were saved (most senior first). */
export async function loadCompanyPeople(db: Db, companyId: string, now: Date): Promise<CompanyPerson[]> {
  const since = new Date(now.getTime() - PEOPLE_CACHE_DAYS * 86_400_000).toISOString();
  const { data, error } = await db
    .from("contacts")
    .select("id, name, title, source_ref, linkedin_url")
    .eq("company_id", companyId)
    .eq("source", "linkedin")
    .gte("enriched_at", since)
    .order("created_at");
  check(error, "load company people");
  return (data ?? []).flatMap((r) => (r.source_ref && r.linkedin_url ? [{ id: r.id, ref: r.source_ref, name: r.name, title: r.title || null, linkedin_url: r.linkedin_url }] : []));
}

/** Do-not-contact check for a person known by their LinkedIn profile (suppression_list.linkedin_url holds the profileRef). */
export async function isProfileSuppressed(db: Db, profileUrl: string): Promise<boolean> {
  const { data, error } = await db.from("suppression_list").select("id").eq("linkedin_url", profileRef(profileUrl)).maybeSingle();
  check(error, "read suppression list");
  return !!data;
}

export function touchesForApolloId(db: Db, apolloId: string, now: Date): Promise<{ lastTouchedAt: string | null; usersThisWeek: number }> {
  return touchesForContact(db, "apollo", apolloId, now);
}

/** Touches for a cached contact, found by its source and key (Apollo id, or profileRef for LinkedIn). */
export async function touchesForContact(db: Db, source: "apollo" | "linkedin", ref: string, now: Date): Promise<{ lastTouchedAt: string | null; usersThisWeek: number }> {
  const c = must(await db.from("contacts").select("id").eq("source", source).eq("source_ref", ref).maybeSingle(), "contacts read");
  if (!c) return { lastTouchedAt: null, usersThisWeek: 0 };
  const { data, error } = await db.from("contact_touches").select("user_id, touched_at").eq("contact_id", c.id).order("touched_at", { ascending: false });
  check(error, "read touches");
  const weekAgo = now.getTime() - 7 * 86_400_000;
  return {
    lastTouchedAt: data?.[0]?.touched_at ?? null,
    usersThisWeek: new Set((data ?? []).filter((t) => Date.parse(t.touched_at) >= weekAgo).map((t) => t.user_id)).size,
  };
}

export async function isSuppressed(db: Db, email: string): Promise<boolean> {
  const { data, error } = await db.from("suppression_list").select("id").eq("email", email.toLowerCase()).maybeSingle();
  check(error, "read suppression list");
  return !!data;
}

/** Recorded when a message is sent or marked sent (collision control counts real outreach). */
export async function recordTouch(db: Db, contactId: string, userId: string, companyId: string): Promise<void> {
  const { error } = await db.from("contact_touches").insert({ contact_id: contactId, user_id: userId, company_id: companyId });
  check(error, "record touch");
}

/**
 * People at this company whose messages are the user's now (audit P7): any message that is no longer a plain draft
 * (approved, scheduled, sent, skipped, cancelled), or a draft the user has reworded (a draft_edits record). A rerun
 * leaves these people's whole set alone and does not pay the writer to redo it.
 */
export async function contactsWithUsersMessages(db: Db, userCompanyId: string): Promise<Set<string>> {
  const { data, error } = await db.from("outreach_messages").select("id, contact_id, status").eq("user_company_id", userCompanyId);
  if (error) throw new Error(`load messages: ${error.message}`);
  const rows = data ?? [];
  const kept = new Set(rows.filter((m) => m.status !== "draft" && m.status !== "admin_review").map((m) => m.contact_id));
  const drafts = rows.filter((m) => !kept.has(m.contact_id));
  if (drafts.length) {
    const edits = await db.from("draft_edits").select("entity_id").eq("entity", "outreach_message").in("entity_id", drafts.map((m) => m.id));
    if (edits.error) throw new Error(`load edits: ${edits.error.message}`);
    const edited = new Set((edits.data ?? []).map((e) => e.entity_id));
    for (const m of drafts) if (edited.has(m.id)) kept.add(m.contact_id);
  }
  return kept;
}

/**
 * Gate 4's answer (audit P1: it was never read). The user picks the roles to go for and approves the tailored CV.
 * The CVs of the chosen roles, among those offered at this gate, are marked approved. Nothing is approved when the
 * user did not approve the CV. The user applies on the company's site by hand (SPEC 4.1), so nothing else follows.
 */
export async function applyGate4(db: Db, userId: string, offeredRoleIds: string[], decision: { roleIds: string[]; cvApproved: boolean }): Promise<{ approved: number }> {
  const chosen = decision.roleIds.filter((id) => offeredRoleIds.includes(id));
  if (!decision.cvApproved || !chosen.length) return { approved: 0 };
  const { data, error } = await db.from("tailored_cvs").update({ status: "approved" }).eq("user_id", userId).in("role_id", chosen).in("status", ["ready", "admin_review", "draft"]).select("id");
  if (error) throw new Error(`approve tailored CVs: ${error.message}`);
  return { approved: data?.length ?? 0 };
}
