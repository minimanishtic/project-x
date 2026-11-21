// Campaign workflow (BUILD_PLAN 1.14, SPEC 12, D16). Deterministic orchestration; agents stay pure.
// Two levels: campaigns.state (cycle) and user_companies.status (one pipeline per approved company).
import {
  A2PreferenceCompiler,
  A6ResearchAnalyst,
  A7ProblemFinder,
  A10CvTailor,
  A16PickAndConfirm,
  A12OutreachWriter,
  A18LinkedInWriter,
  noteWording,
  A18Output,
  AgentNeedsHumanError,
  assignmentWriterFor,
  compileFilters,
  assignmentCritic,
  emailCritic,
  finaliseBrief,
  finaliseEmails,
  finaliseLinkedIn,
  linkedinCritic,
  isBriefFresh,
  pickTemplate,
  strongestCompetency,
  profileSummary,
  releasableDraft,
  runAgent,
  runWithCritic,
  type AgentContext,
  type A7Output,
  type A8Input,
  type AgentResult,
  type LlmClient,
} from "@app/agents";
import { BudgetExceededError, CYCLE_CAPS, briefUrl, connectionNote, grantsAccess, newBriefToken } from "@app/core";
import { cvLayout, renderAssignmentPdf, renderCvDocx, renderCvPdf } from "@app/docs";
import { loadBundledEngine, loadEngine, pinEngineVersion, registerEngine, type EngineRegistryDb } from "@app/engines";
import type { Db } from "@app/integrations/db";
import { dedupHash } from "@app/integrations/jobs";
import { VendorError, type CallContext } from "@app/integrations/base";
import type { OpsAlerter } from "@app/integrations/ops";
import type { Tracer } from "@app/integrations/langfuse";
import {
  ASSIGNMENT_LAYOUTS,
  AssignmentBody,
  Brief,
  CanonicalCv,
  EngineConfig,
  LAUNCH_FUNCTION,
  Preferences,
  type CompanyStage,
  type CompiledFilters,
  type EngineFunction,
  type GateDecision,
  type Json,
  type RejectionRecord,
  CachedResearch,
  Claim,
  type OutreachReview,
} from "@app/schemas";
import { gate, type GateNotifier, type TokenRuntime } from "./gate";
import {
  cacheRoles,
  isProfileSuppressed,
  isSuppressed,
  loadCachedBrief,
  applyGate4,
  contactsWithUsersMessages,
  loadCompanyPeople,
  recordAgentRuns,
  saveAtsDetection,
  saveBrief,
  saveCompanyPeople,
  saveShortlist,
  touchesForApolloId,
  touchesForContact,
  upsertContact,
} from "./persist";
import { checkOpenRoles, findRoles, laneWords, matchRoles, type RoleSources } from "./stages/roles";
import { collectHiringLeads } from "./stages/discovery";
import { runShortlist } from "./stages/shortlist";
import { mapLinkedInContacts, type LinkedInPerson } from "./stages/linkedin-contacts";
import { mapStakeholders, type StakeholderDeps } from "./stages/stakeholders";
import { supabaseGateStore } from "./stores";
import { lookupPeople, type ResearchDeps } from "./research/collectors";
import { bumpCounter, contactsUsedElsewhere, setCounter, tailoredCvsUsed } from "./counters";
import { evidenceLabel, runResearchEngine, sourceType, urlFinder } from "./research/engine-run";
import { found, must, soft } from "@app/integrations/db";

export interface WorkflowDeps {
  db: Db;
  llm: LlmClient;
  tokens: TokenRuntime;
  notify: GateNotifier;
  sources: RoleSources;
  apollo: StakeholderDeps["apollo"];
  /**
   * Where contacts come from (D208, D211). "linkedin": the people research found, written to by hand on LinkedIn, no
   * Apollo. "apollo" or absent (demo mode, older tests): Apollo search and enrichment, email outreach.
   */
  contactSource?: "apollo" | "linkedin";
  storage: { upload(path: string, bytes: Uint8Array, contentType: string): Promise<void> };
  tracer: Tracer;
  ops: OpsAlerter;
  appEnv: string;
  /** Base URL for links in emails (the brief link, D158). */
  appUrl: string;
  now(): Date;
  startCompanyPipeline(userCompanyId: string, userId: string): Promise<void>;
  /** Live sources and Claude (not the offline demo model): discovery uses job-board leads and must web-search. */
  liveSearch?: boolean;
  /**
   * Tool research (two-pass engine, D192 to D202): collectors, then A14 to A16. Absent (demo mode, tests without it):
   * the older A6 web search and A7 path runs instead.
   */
  research?: (call: CallContext, asOf: string, findUrls: ResearchDeps["findUrls"]) => ResearchDeps;
}

type CampaignState = "draft" | "onboarding" | "shortlisting" | "await_g2" | "active" | "paused" | "closed" | "failed";
type CompanyStatus =
  | "researching" | "await_g3" | "await_g4" | "enriching" | "drafting" | "await_g5" | "sending" | "tracking" | "done" | "failed" | "no_contact_available"
  | "insufficient_evidence";

/** Why the pipeline stopped a company on purpose (audit P1, W7). Shown to the user in plain words (apps/web/components/ui.tsx). */
export type StopReason = "brief_not_approved" | "needs_review" | "data_source_refused";

function ok<T>(r: { data: T; error: { message: string } | null }, what: string): NonNullable<T> {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  if (r.data == null) throw new Error(`${what}: not found`);
  return r.data as NonNullable<T>;
}

async function setCampaign(db: Db, id: string, patch: { state?: CampaignState; paused_reason?: string | null; resume_state?: string | null; engine_version_id?: string; payment_token_id?: string | null; counters_json?: Json }) {
  const { error } = await db.from("campaigns").update(patch as never).eq("id", id);
  if (error) throw new Error(`update campaign: ${error.message}`);
}

async function setCompany(db: Db, id: string, status: CompanyStatus) {
  // A company that moves on is no longer stopped: the reason is cleared with the status change.
  const { error } = await db.from("user_companies").update({ status, stop_reason: null }).eq("id", id);
  if (error) throw new Error(`update user_company: ${error.message}`);
}

/** A deliberate stop with its reason (audit W7): not a failure, and never shown as one. */
async function stopCompany(db: Db, id: string, reason: StopReason) {
  const { error } = await db.from("user_companies").update({ status: "stopped", stop_reason: reason }).eq("id", id);
  if (error) throw new Error(`update user_company: ${error.message}`);
}

async function audit(db: Db, userId: string, action: string, entity: string, entityId: string, after: unknown) {
  must(await db.from("audit_log").insert({ actor_id: null, subject_user_id: userId, action, entity, entity_id: entityId, after_json: after as Json }), "audit_log insert");
}

export function engineRegistry(db: Db): EngineRegistryDb {
  return {
    async upsertVersion(row) {
      // A released version is never overwritten: registering a draft with the same semver keeps the release (C2).
      const existing = must(await db.from("engine_versions").select("id, status").eq("function", row.function).eq("semver", row.semver).maybeSingle(), "engine_versions read");
      if (existing && existing.status !== "draft") return { id: existing.id };
      const { data, error } = await db
        .from("engine_versions")
        .upsert({ function: row.function, semver: row.semver, status: row.status as "draft" | "released", config_json: row.config_json as never }, { onConflict: "function,semver" })
        .select("id")
        .single();
      if (error) throw new Error(`register engine: ${error.message}`);
      return { id: data.id };
    },
    async latestVersion(fn, statuses) {
      const { data, error } = await db.from("engine_versions").select("id, semver, status, config_json").eq("function", fn).in("status", statuses as ("draft" | "released")[]);
      if (error) throw new Error(`read engines: ${error.message}`);
      const { compareSemver } = await import("@app/engines");
      return [...(data ?? [])].sort((a, b) => compareSemver(b.semver, a.semver))[0] ?? null;
    },
  };
}

interface Loaded {
  campaign: { id: string; user_id: string; engine_version_id: string | null; counters_json: Record<string, number>; state: CampaignState };
  profile: { cv: CanonicalCv; preferences: Preferences; concierge: boolean; function: EngineFunction; email: string | null };
}

async function loadCampaign(db: Db, campaignId: string): Promise<Loaded> {
  const c = ok(await db.from("campaigns").select("id, user_id, engine_version_id, counters_json, state").eq("id", campaignId).single(), "load campaign");
  const p = ok(await db.from("profiles").select("cv_json, preferences_json, concierge, function, email").eq("user_id", c.user_id).single(), "load profile");
  if (!p.cv_json) throw new Error("profile has no parsed CV yet");
  return {
    campaign: { ...c, counters_json: (c.counters_json ?? {}) as Record<string, number>, state: c.state as CampaignState },
    profile: {
      cv: CanonicalCv.parse(p.cv_json),
      preferences: Preferences.parse(p.preferences_json),
      concierge: p.concierge,
      function: (p.function ?? LAUNCH_FUNCTION) as EngineFunction,
      email: p.email,
    },
  };
}

async function engineFor(deps: WorkflowDeps, loaded: Loaded): Promise<{ id: string; config: EngineConfig; templates: Record<string, string> }> {
  const reg = engineRegistry(deps.db);
  if (loaded.campaign.engine_version_id) {
    const r = ok(await deps.db.from("engine_versions").select("id, config_json").eq("id", loaded.campaign.engine_version_id).single(), "load engine");
    const stored = r.config_json as EngineConfig & { templates?: Record<string, string> };
    return { id: r.id, config: EngineConfig.parse(stored), templates: stored.templates ?? {} };
  }
  // Outside production the current engine is registered so a draft can be pinned (production uses released only).
  // Locally it is read from engines/; a deployed worker has no engines/ folder and reads the bundle (C2, D148).
  if (deps.appEnv !== "production") await registerEngine(reg, deps.appEnv === "local" ? loadEngine(loaded.profile.function) : loadBundledEngine(loaded.profile.function));
  const pinned = await pinEngineVersion(reg, loaded.profile.function, deps.appEnv);
  await setCampaign(deps.db, loaded.campaign.id, { engine_version_id: pinned.id });
  return { id: pinned.id, config: pinned.config, templates: pinned.templates };
}

/** Stage failures: budget pauses the campaign; needs-human and a refused data source stop the company with a reason and alert admin. */
async function guard<T>(deps: WorkflowDeps, ctx: { campaignId: string; userId: string; userCompanyId?: string }, fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof BudgetExceededError) {
      const data = soft(await deps.db.from("campaigns").select("state").eq("id", ctx.campaignId).single(), "campaigns read");
      await setCampaign(deps.db, ctx.campaignId, { state: "paused", paused_reason: "cost_cap", resume_state: data?.state === "paused" ? null : (data?.state ?? null) });
      await deps.ops.send({ level: "warning", kind: "cost_over_budget", title: e.message, details: { campaignId: ctx.campaignId } });
      return null;
    }
    if (e instanceof AgentNeedsHumanError) {
      if (ctx.userCompanyId) await stopCompany(deps.db, ctx.userCompanyId, "needs_review");
      await audit(deps.db, ctx.userId, "stage.needs_human", "user_companies", ctx.userCompanyId ?? ctx.campaignId, { agent: e.agent, reasons: e.reasons });
      await deps.ops.send({ level: "warning", kind: "needs_human", title: `${e.agent} needs review`, details: { reasons: e.reasons } });
      return null;
    }
    // D181: a vendor error that a retry cannot fix (bad answer, rejected request) stops here: no task retry that would
    // repeat paid work. The company is marked failed, or the campaign paused for admin review, and admin is alerted.
    if (e instanceof VendorError && e.errorClass !== "retryable") {
      if (ctx.userCompanyId) await stopCompany(deps.db, ctx.userCompanyId, "data_source_refused");
      else await setCampaign(deps.db, ctx.campaignId, { state: "paused", paused_reason: "admin" });
      await audit(deps.db, ctx.userId, "stage.vendor_error", ctx.userCompanyId ? "user_companies" : "campaigns", ctx.userCompanyId ?? ctx.campaignId, { vendor: e.vendor, class: e.errorClass, error: e.message.slice(0, 500) });
      await deps.ops.send({ level: "warning", kind: "needs_human", title: `${e.vendor} error needs review`, details: { campaignId: ctx.campaignId, userCompanyId: ctx.userCompanyId ?? null, error: e.message.slice(0, 300) } });
      return null;
    }
    throw e;
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Campaign (parent run): Gate 1, payment, shortlist, Gate 2, start company pipelines.
// ---------------------------------------------------------------------------------------------------------------
export async function runCampaign(deps: WorkflowDeps, campaignId: string): Promise<{ state: CampaignState; approved: string[] }> {
  const loaded = await loadCampaign(deps.db, campaignId);
  const { campaign, profile } = loaded;
  const engine = await engineFor(deps, loaded);
  const trace = deps.tracer.trace("campaign", { campaignId, userId: campaign.user_id, engineVersion: engine.id });
  const actx: AgentContext = { llm: deps.llm, engine: engine.config, call: { userId: campaign.user_id, campaignId, step: "campaign" }, trace };
  const gates = { tokens: deps.tokens, store: supabaseGateStore(deps.db), notify: deps.notify };
  const recordRuns = (runs: AgentResult<unknown>[]) => recordAgentRuns(deps.db, { userId: campaign.user_id, campaignId, engineVersionId: engine.id, traceId: trace.traceId }, runs);

  // Audit P3: a run that starts again from the top (a Trigger.dev retry, or a resume) must not move the campaign's
  // state backwards or redo paid work. A gate already decided is read back from the database.
  const alreadyDecided = async (kind: "g1" | "g2") => !!(await gates.store.priorDecision?.({ campaignId, kind, userCompanyId: null }));

  try {
    // Gate 1: confirm profile, function and preferences.
    if (!(await alreadyDecided("g1"))) await setCampaign(deps.db, campaignId, { state: "onboarding" });
    const g1 = await gate(gates, { campaignId, kind: "g1", userCompanyId: null });
    if (!g1) return { state: "paused", approved: [] };

    // D18: payment after Gate 1, before shortlisting.
    const paid = await hasActiveSubscriptionDb(deps.db, campaign.user_id, deps.now());
    if (!paid) {
      const token = await deps.tokens.createToken({ timeout: "30d", tags: [`campaign:${campaignId}`, "payment"], idempotencyKey: `payment:${campaignId}` });
      await setCampaign(deps.db, campaignId, { state: "paused", paused_reason: "no_subscription", resume_state: "shortlisting", payment_token_id: token.id });
      const res = await deps.tokens.waitForToken(token.id);
      if (!res.ok) return { state: "paused", approved: [] };
      await setCampaign(deps.db, campaignId, { paused_reason: null, resume_state: null, payment_token_id: null });
    }

    // Shortlist. Checkpoint (audit P3): the saved shortlist rows. When they exist the paid shortlist is not run again;
    // a second run would search with different input (this cycle's own companies would count as "already seen").
    const existing = must(await deps.db.from("user_companies").select("id, company_id, role_checked_at").eq("campaign_id", campaignId).order("fit_score", { ascending: false }), "user_companies read") ?? [];
    if (!existing.length) await setCampaign(deps.db, campaignId, { state: "shortlisting" });
    const shortlisted = existing.length ? await resumeShortlist(deps, campaign.user_id, existing, engine.config, { ...actx.call, step: "shortlist-roles" }) : await guard(deps, { campaignId, userId: campaign.user_id }, async () => {
      const rejections = await pastRejections(deps.db, campaign.user_id);
      const a2 = rejections.length ? await runAgent(A2PreferenceCompiler, { preferences: profile.preferences, rejections }, actx) : null;
      const filters = compileFilters({ preferences: profile.preferences, rejections }, a2?.output ?? null, engine.config);
      must(await deps.db.from("profiles").update({ compiled_filters_json: filters as never }).eq("user_id", campaign.user_id), "profiles update");
      const leads = deps.liveSearch
        ? (await collectHiringLeads(deps.sources.apify, { lanes: filters.target_lanes, markets: filters.markets, maxPerQuery: 30, excludeTitles: profile.preferences.role_families_out }, { ...actx.call, step: "discovery-listings" })).leads
        : [];
      const res = await runShortlist(
        actx,
        { cv: profile.cv, filters, excludeDomains: await seenDomains(deps.db, campaign.user_id), n: CYCLE_CAPS.approvedCompanies, now: deps.now() },
        { hiringLeads: leads, requireDiscoverySearch: deps.liveSearch },
      );
      await recordRuns(a2 ? [a2, ...res.runs] : res.runs);
      const saved = await saveShortlist(deps.db, campaignId, res.picked);
      await labelShortlistRoles(deps, campaign.user_id, saved, filters, engine.config, { ...actx.call, step: "shortlist-roles" });
      return saved;
    });
    if (!shortlisted) return { state: "paused", approved: [] };

    // Gate 2: approve or reject each company.
    if (!(await alreadyDecided("g2"))) await setCampaign(deps.db, campaignId, { state: "await_g2" });
    const g2 = await gate(gates, { campaignId, kind: "g2", userCompanyId: null, data: { userCompanyIds: shortlisted.map((s) => s.userCompanyId) } });
    if (!g2 || g2.kind !== "g2") return { state: "paused", approved: [] };
    const approved: string[] = [];
    const toStart: string[] = [];
    for (const d of g2.companies) {
      // Audit P3: only a company still waiting for this decision changes. Replaying a decided Gate 2 must not put a
      // company that has moved on (a brief written, messages drafted) back to "researching".
      if (d.approve) {
        const moved = must(await deps.db.from("user_companies").update({ status: "researching", stop_reason: null }).eq("id", d.userCompanyId).eq("status", "proposed").select("id"), "user_companies update");
        approved.push(d.userCompanyId);
        if (moved?.length || (await nothingStarted(deps.db, d.userCompanyId))) toStart.push(d.userCompanyId);
      } else {
        must(await deps.db.from("user_companies").update({ status: "rejected", rejection_reason: [d.reason ?? "other", d.note].filter(Boolean).join(": ") }).eq("id", d.userCompanyId).eq("status", "proposed"), "user_companies update");
      }
    }
    await setCampaign(deps.db, campaignId, { state: "active" });
    // The pipeline's own idempotency key (pipeline:{id}) makes a second start within the same run a no-op.
    for (const id of toStart) await deps.startCompanyPipeline(id, campaign.user_id);
    return { state: "active", approved };
  } finally {
    trace.end();
  }
}

/**
 * D164: role check per shortlisted company before Gate 2, so "no opening" shows before any brief is written. Same
 * sources as stage 4 (job feed, careers page, then job boards), no AI calls. A failed check is stored as 'unknown'.
 */
/**
 * Audit P3 checkpoint: the shortlist is already saved. Returns its rows, and finishes the role labels for any company
 * an earlier attempt did not get to (the filters are the ones that attempt compiled and saved on the profile).
 */
async function resumeShortlist(
  deps: WorkflowDeps,
  userId: string,
  rows: { id: string; company_id: string; role_checked_at: string | null }[],
  engine: EngineConfig,
  call: CallContext,
): Promise<{ userCompanyId: string; companyId: string }[] | null> {
  const unlabelled = rows.filter((r) => !r.role_checked_at).map((r) => ({ userCompanyId: r.id, companyId: r.company_id }));
  if (unlabelled.length) {
    const p = found(await deps.db.from("profiles").select("compiled_filters_json").eq("user_id", userId).single(), "profiles read");
    const filters = p?.compiled_filters_json as CompiledFilters | null;
    if (filters) {
      const done = await guard(deps, { campaignId: call.campaignId!, userId }, async () => (await labelShortlistRoles(deps, userId, unlabelled, filters, engine, call), true));
      if (!done) return null;
    }
  }
  return rows.map((r) => ({ userCompanyId: r.id, companyId: r.company_id }));
}

/** True while an approved company has no saved work and no gate: its pipeline has not got anywhere yet. */
async function nothingStarted(db: Db, userCompanyId: string): Promise<boolean> {
  const uc = found(await db.from("user_companies").select("status").eq("id", userCompanyId).single(), "user_companies read");
  if (uc?.status !== "researching") return false;
  const fits = await db.from("user_problem_fits").select("id", { count: "exact", head: true }).eq("user_company_id", userCompanyId);
  if (fits.error) throw new Error(`user_problem_fits count: ${fits.error.message}`);
  const gatesOpen = await db.from("gates").select("id", { count: "exact", head: true }).eq("user_company_id", userCompanyId);
  if (gatesOpen.error) throw new Error(`gates count: ${gatesOpen.error.message}`);
  return (fits.count ?? 0) === 0 && (gatesOpen.count ?? 0) === 0;
}

async function labelShortlistRoles(
  deps: WorkflowDeps,
  userId: string,
  saved: { userCompanyId: string; companyId: string }[],
  filters: CompiledFilters,
  engine: EngineConfig,
  call: CallContext,
): Promise<void> {
  let paidSearches = 0;
  for (let i = 0; i < saved.length; i += 5) {
    await Promise.all(
      saved.slice(i, i + 5).map(async (s) => {
        let patch: { role_check: "open" | "none" | "unknown"; role_check_json: Json | null };
        try {
          const c = ok(await deps.db.from("companies").select("name, domain, careers_url, ats_provider, ats_slug, markets").eq("id", s.companyId).single(), "load company");
          const r = await checkOpenRoles(deps.sources, { ...c, ats_provider: c.ats_provider as never, markets: c.markets as ("US" | "IN")[] }, filters, engine, call);
          if (r.detected) await saveAtsDetection(deps.db, s.companyId, r.detected.provider, r.detected.slug);
          paidSearches += r.paidSearches;
          // Audit O2: every source tried, what it returned or why it failed, and how the postings narrowed.
          patch = { role_check: r.status, role_check_json: { postings: r.postings, via: r.via, paid_searches: r.paidSearches, attempts: r.attempts, counts: r.counts, rejected: r.rejected } as unknown as Json };
        } catch (e) {
          await audit(deps.db, userId, "shortlist.role_check_failed", "user_companies", s.userCompanyId, { error: e instanceof Error ? e.message : String(e) });
          patch = { role_check: "unknown", role_check_json: null };
        }
        must(await deps.db.from("user_companies").update({ ...patch, role_checked_at: deps.now().toISOString() }).eq("id", s.userCompanyId), "user_companies update");
      }),
    );
  }
  // Counted once after the batches. Each search's cost is in usage_ledger.
  if (paidSearches) await bumpCounter(deps.db, call.campaignId!, "role_check_paid_searches", paidSearches);
}

async function hasActiveSubscriptionDb(db: Db, userId: string, now: Date): Promise<boolean> {
  const data = must(await db.from("subscriptions").select("provider, status, provider_status, current_period_end").eq("user_id", userId).maybeSingle(), "subscriptions read");
  return grantsAccess(data, now); // D126: Razorpay `pending` keeps access until `halted`
}

async function seenDomains(db: Db, userId: string): Promise<string[]> {
  const data = must(await db.from("user_companies").select("companies!inner(domain), campaigns!inner(user_id)").eq("campaigns.user_id", userId), "user_companies read");
  return (data ?? []).map((r) => (r.companies as unknown as { domain: string }).domain);
}

async function pastRejections(db: Db, userId: string): Promise<RejectionRecord[]> {
  const data = must(await db
    .from("user_companies")
    .select("rejection_reason, companies!inner(name, stage), campaigns!inner(user_id)")
    .eq("campaigns.user_id", userId)
    .eq("status", "rejected"), "user_companies read");
  return (data ?? []).map((r) => {
    const c = r.companies as unknown as { name: string; stage: string | null };
    const [reason, ...note] = (r.rejection_reason ?? "other").split(": ");
    const known = ["wrong_stage", "wrong_industry", "wrong_location", "too_big", "too_small", "not_interested", "already_applied", "other"];
    return {
      company_name: c.name,
      company_stage: (["seed", "series_a", "series_b", "series_c", "growth", "public", "gcc"].includes(c.stage ?? "") ? c.stage : null) as RejectionRecord["company_stage"],
      company_industry: null,
      reason: (known.includes(reason!) ? reason : "other") as RejectionRecord["reason"],
      note: note.join(": ") || null,
    };
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Company pipeline (child run per approved company, concurrency key = user_id).
// ---------------------------------------------------------------------------------------------------------------
const MAX_G3_ROUNDS = 3;

export async function runCompanyPipeline(deps: WorkflowDeps, userCompanyId: string): Promise<CompanyStatus | "stopped"> {
  const uc = ok(
    await deps.db.from("user_companies").select("id, campaign_id, company_id, status, companies!inner(id, name, domain, size, careers_url, ats_provider, ats_slug, markets, stage)").eq("id", userCompanyId).single(),
    "load user_company",
  );
  const company = uc.companies as unknown as {
    id: string; name: string; domain: string; size: string | null; careers_url: string | null; ats_provider: string; ats_slug: string | null; markets: string[]; stage: string | null;
  };
  const loaded = await loadCampaign(deps.db, uc.campaign_id);
  const { campaign, profile } = loaded;
  const engine = await engineFor(deps, loaded);
  const userId = campaign.user_id;
  const trace = deps.tracer.trace("company-pipeline", { userCompanyId, company: company.domain });
  const actx: AgentContext = { llm: deps.llm, engine: engine.config, call: { userId, campaignId: campaign.id, step: "company" }, trace };
  const gates = { tokens: deps.tokens, store: supabaseGateStore(deps.db), notify: deps.notify };
  const runs: AgentResult<unknown>[] = [];
  const ctx = { campaignId: campaign.id, userId, userCompanyId };
  const filters = compileFilters({ preferences: profile.preferences, rejections: [] }, null, engine.config);
  const summary = profileSummary(profile.cv, filters);
  const release = !profile.concierge; // SPEC 4.3: concierge drafts go to admin QA first

  try {
    // D211: a company whose roles gate (Gate 4) is already decided restarts at the contacts step, so a rerun after a
    // failure there does not pay for research, the brief or the role work again.
    let basis = await resumeAtContacts(deps.db, userCompanyId);
    if (!basis) {
      // Audit P2: a run that starts again from the top (a Trigger.dev retry or an admin retry) keeps what is saved.
      // Checkpoints are the rows themselves: the saved problems, and the gate opened at the end of each stage.
      type Researched = Awaited<ReturnType<typeof research>>;
      let researched: Researched | null = null;
      /** The company's research, loaded once. With the problems already saved, no pick is paid for again. */
      const researchOnce = async (pick: boolean) => (researched ??= await guard(deps, ctx, () => research(deps, actx, company, summary, profile.function, runs, { pick })));

      let problems: SavedProblem[] | null = await loadSavedProblems(deps.db, userCompanyId);
      if (!problems.length) {
        // Research (cached per company, 14 days), then problems for this CV.
        await setCompany(deps.db, userCompanyId, "researching");
        const fresh = await researchOnce(true);
        if (!fresh) return "stopped";
        problems = await guard(deps, ctx, () => saveProblems(deps, { userId, userCompanyId, companyId: company.id, fn: profile.function }, fresh.brief, fresh.problems!));
      }
      if (!problems) return "stopped";
      if (problems.length === 0) {
        // Not enough public evidence for a credible plan: no invented problem. Offer a replacement (like D20).
        await setCompany(deps.db, userCompanyId, "insufficient_evidence");
        await bumpCounter(deps.db, campaign.id, "replacements_offered");
        return "insufficient_evidence";
      }

      // Assignment + Gate 3 (pick a problem, approve). Up to 3 rounds.
      let chosen = problems[0]!;
      let approvedAssignment = false;
      for (let round = 1; round <= MAX_G3_ROUNDS && !approvedAssignment; round++) {
        // Checkpoint (audit P2): this round's gate exists once its brief is written. A replay must not write the brief
        // again: a new version would replace the one the user is reading, has edited or has approved.
        const opened = await openedGate(deps.db, userCompanyId, "g3", round);
        if (!opened) {
          const r = await researchOnce(false);
          if (!r) return "stopped";
          const picked = chosen;
          const done = await guard(deps, ctx, () => writeAssignment(deps, actx, { userId, userCompanyId, companyName: company.name, brief: r.brief, synthesis: r.synthesis, chosen: picked, engine, profile, round, release, runs }));
          if (!done) return "stopped";
          must(await deps.db.from("user_companies").update({ selected_problem_id: chosen.id }).eq("id", userCompanyId), "user_companies update");
        }
        if (opened?.status !== "decided") await setCompany(deps.db, userCompanyId, "await_g3");
        const g3 = await gate(gates, { campaignId: campaign.id, kind: "g3", userCompanyId, data: { round }, round });
        if (!g3 || g3.kind !== "g3") return "stopped";
        const pick = problems.find((p) => p.id === g3.problemStatementId) ?? chosen;
        approvedAssignment = g3.approve && pick.id === chosen.id;
        chosen = pick;
        if (round === MAX_G3_ROUNDS && !approvedAssignment) {
          // Audit P1: the pipeline used to go on to roles and outreach with a brief the user had turned down. It stops
          // here: nothing is built on an unapproved brief. The company shows why, and admin is told.
          // DECISION-NEEDED: what the user can do next (pick one of the three versions, ask for one more, or swap the company)? (Q67)
          await audit(deps.db, userId, "gate.g3.rounds_exhausted", "user_companies", userCompanyId, { rounds: round });
          await stopCompany(deps.db, userCompanyId, "brief_not_approved");
          await deps.ops.send({ level: "info", kind: "brief_not_approved", title: `No brief approved in ${round} rounds for ${company.name}`, details: { campaignId: campaign.id, userCompanyId } });
          return "stopped";
        }
      }

      // Roles + tailored CVs + Gate 4. Checkpoint (audit P2): Gate 4 exists once the role work is done; a replay reads
      // the roles it was opened with and does not search, score or tailor again.
      const g4opened = await openedGate(deps.db, userCompanyId, "g4");
      // The CV tailor is told the company's tier, which is in the company's research (free when cached).
      const forRoles = g4opened ? null : await researchOnce(false);
      if (!g4opened && !forRoles) return "stopped";
      const roleIds = g4opened ? ((g4opened.data as { roleIds?: string[] } | null)?.roleIds ?? []) : await guard(deps, ctx, async () => {
        const found = await findRoles(deps.sources, { name: company.name, domain: company.domain, careers_url: company.careers_url, ats_provider: company.ats_provider as never, ats_slug: company.ats_slug, markets: company.markets as ("US" | "IN")[] }, laneWords(filters.target_lanes, engine.config.prefilter.lane_title_words), actx.call);
        if (found.detected) await saveAtsDetection(deps.db, company.id, found.detected.provider, found.detected.slug);
        // Audit O2: what each source returned, kept so "no roles" can be told from "a source failed".
        await audit(deps.db, userId, "roles.search", "user_companies", userCompanyId, { via: found.via, found: found.jobs.length, attempts: found.attempts });
        const m = await matchRoles({ ...actx, call: { ...actx.call, step: "roles" } }, { jobs: found.jobs, cv: profile.cv, filters, preferences: profile.preferences, maxScored: 10, keep: 3 });
        runs.push(...m.runs);
        const cached = await cacheRoles(deps.db, company.id, m.matched.map((x) => ({ ...x.job, dedup_hash: dedupHash(x.job) })));
        const out: string[] = [];
        for (const x of m.matched) {
          const roleId = cached.get(dedupHash(x.job));
          if (!roleId) continue;
          // Counted from the saved CVs (audit P4): tailoring the same role again on a rerun does not use up the cap.
          const cvsUsed = await tailoredCvsUsed(deps.db, userId, campaign.id, roleId);
          if (cvsUsed >= CYCLE_CAPS.tailoredCvs) break;
          const t = await runAgent(
            A10CvTailor,
            { cv: profile.cv, role: { title: x.job.title, company: company.name, description: x.job.description }, jd_keywords: [], company_tier: forRoles!.brief.company_tier },
            { ...actx, call: { ...actx.call, step: "cv" } },
          );
          runs.push(t);
          // Audit A1: what code put back to the CV's own wording when the tailoring failed the fact lock twice.
          if (t.repaired?.length) await audit(deps.db, userId, "cv.reverted_to_source", "roles", roleId, { notes: t.repaired });
          const { factLock } = await import("@app/core");
          const lock = factLock(profile.cv, t.output);
          if (lock.errors.length) throw new AgentNeedsHumanError("A10", lock.errors);
          const layout = cvLayout(profile.cv, t.output, [profile.cv.location, profile.email].filter(Boolean).join(" | "));
          const base = `${userId}/cvs/${roleId}/v1`;
          await deps.storage.upload(`${base}.pdf`, await renderCvPdf(layout), "application/pdf");
          await deps.storage.upload(`${base}.docx`, await renderCvDocx(layout), "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
          must(await deps.db.from("tailored_cvs").upsert(
            { user_id: userId, role_id: roleId, version: 1, cv_json: t.output as never, fact_map_json: lock.factMap as never, pdf_path: `${base}.pdf`, docx_path: `${base}.docx`, status: release ? "ready" : "admin_review", released_to_user: release },
            { onConflict: "user_id,role_id,version" },
          ), "tailored_cvs upsert");
          await setCounter(deps.db, campaign.id, "tailored_cvs", cvsUsed + 1);
          out.push(roleId);
        }
        return out;
      });
      if (!roleIds) return "stopped";
      if (g4opened?.status !== "decided") await setCompany(deps.db, userCompanyId, "await_g4");
      const g4 = await gate(gates, { campaignId: campaign.id, kind: "g4", userCompanyId, data: { roleIds } });
      if (!g4 || g4.kind !== "g4") return "stopped";
      // Audit P1: Gate 4's answer is acted on. The CVs of the roles the user chose are marked approved.
      const g4done = await applyGate4(deps.db, userId, roleIds, g4);
      await audit(deps.db, userId, "gate.g4.applied", "user_companies", userCompanyId, { offered: roleIds.length, chosen: g4.roleIds.length, cv_approved: g4.cvApproved, approved: g4done.approved });
      basis = { statement: chosen.problem.statement, claims: chosen.claims };
    }

    // Checkpoint (audit P2): Gate 5 exists once the messages are drafted. A replay goes straight to the gate: it does
    // not pick people or pay the writer again, and the drafts the user is reading stay as they are.
    const g5opened = await openedGate(deps.db, userCompanyId, "g5");
    if (g5opened) {
      if (g5opened.status !== "decided") await setCompany(deps.db, userCompanyId, "await_g5");
      const again = await gate(gates, { campaignId: campaign.id, kind: "g5", userCompanyId, data: g5opened.data });
      if (!again || again.kind !== "g5") return "stopped";
      await applyG5(deps.db, userCompanyId, again);
      await setCompany(deps.db, userCompanyId, "tracking");
      return "tracking";
    }

    // Contacts: the people research found on LinkedIn (D211) or, on the older path, Apollo search and enrichment.
    await setCompany(deps.db, userCompanyId, "enriching");
    const linkedin = deps.contactSource === "linkedin";
    const contacts = await guard(deps, ctx, async () => {
      // Counted from the people who have messages at the cycle's other companies (audit P4), so running this step
      // again for the same company does not use up the cycle's allowance.
      const used = await contactsUsedElsewhere(deps.db, campaign.id, userCompanyId);
      const sctx = { ...actx, call: { ...actx.call, step: "stakeholders" } };
      const stageInput = { company: { name: company.name, domain: company.domain, size: company.size, stage: (company.stage as CompanyStage | null) ?? null }, lanes: profile.preferences.target_lanes, cycleContactsRemaining: CYCLE_CAPS.enrichedContacts - used, now: deps.now() };
      const saved: { id: string; contact: { name: string; title: string }; role: "lead" | "recruiter" }[] = [];
      let none: boolean;
      let others: string[] = [];
      if (linkedin) {
        const people = await companyPeopleFor(deps, actx.call, company, { userId, userCompanyId });
        const r = await mapLinkedInContacts(sctx, { touches: (ref) => touchesForContact(deps.db, "linkedin", ref, deps.now()), suppressed: (ref) => isProfileSuppressed(deps.db, ref) }, { ...stageInput, people });
        runs.push(...r.runs);
        for (const c of r.contacts) saved.push({ id: c.id, contact: { name: c.name, title: c.title }, role: c.role });
        none = r.noContactAvailable;
        others = r.others.map((p) => p.id);
      } else {
        const r = await mapStakeholders(sctx, { apollo: deps.apollo, touches: (id) => touchesForApolloId(deps.db, id, deps.now()), suppressed: (e) => isSuppressed(deps.db, e) }, stageInput);
        runs.push(...r.runs);
        for (const c of r.contacts) saved.push({ id: await upsertContact(deps.db, company.id, c), contact: c, role: "lead" });
        none = r.noContactAvailable;
      }
      if (saved.length) await setCounter(deps.db, campaign.id, "contacts", used + saved.length);
      return { saved, none, others };
    });
    if (!contacts) return "stopped";
    if (contacts.none) {
      // D20: no contact available this cycle; the user is offered a replacement company that does not count toward 15.
      await setCompany(deps.db, userCompanyId, "no_contact_available");
      await bumpCounter(deps.db, campaign.id, "replacements_offered");
      return "no_contact_available";
    }

    // Outreach drafts with the critic gate.
    await setCompany(deps.db, userCompanyId, "drafting");
    const assignment = ok(await deps.db.from("assignments").select("body_json").eq("user_company_id", userCompanyId).order("version", { ascending: false }).limit(1).single(), "load assignment");
    const body = AssignmentBody.parse(assignment.body_json);
    const keys = ASSIGNMENT_LAYOUTS[body.layout];
    const link = briefUrl(deps.appUrl, await ensureBriefToken(deps.db, userCompanyId));
    const drafted = await guard(deps, ctx, async () => {
      // D181: a contact whose emails fail the critic twice (or a non-retryable vendor error) is skipped and recorded;
      // the other contacts' drafts are kept. The company fails only when no contact could be drafted.
      let draftedCount = 0;
      let lastError: unknown = null;
      // Audit P7: messages the user approved, reworded, sent or skipped are never written over by a rerun.
      const usersOwn = await contactsWithUsersMessages(deps.db, userCompanyId);
      const keptFor = contacts.saved.filter((c) => usersOwn.has(c.id));
      if (keptFor.length) await audit(deps.db, campaign.user_id, "outreach.kept_users_messages", "user_companies", userCompanyId, { contacts: keptFor.length });
      for (const { id: contactId, contact, role: contactRole } of contacts.saved) {
        if (usersOwn.has(contactId)) {
          draftedCount++;
          continue;
        }
        try {
          const base = {
            sender_name: profile.cv.name,
            company_name: company.name,
            contact: { first_name: contact.name.split(" ")[0] ?? contact.name, title: contact.title },
            problem: basis.statement,
            assignment_title: body.slots[keys.titleKey] ?? "",
            claims: basis.claims,
            matching_win: body.slots[keys.winKey] ?? "",
            brief_url: link,
          };
          const cctx = { ...actx, call: { ...actx.call, step: "critic" } };
          const octx = { ...actx, call: { ...actx.call, step: "outreach" } };
          let subject: string | null;
          let claimIds: string[];
          // D168: due dates are set when the message before is marked sent (scheduleNextFollowUp), not from drafting.
          let rows: { kind: "initial" | "follow_up_1" | "follow_up_2"; body: string }[];
          // The reviewer's verdict on the set, shown at Gate 5 (D214). Kept on the first message.
          let review: OutreachReview | null = null;
          if (linkedin) {
            // D211: the three kinds are reused. initial = the connection note, follow_up_1 = the message for when the
            // person accepts (it carries the brief link), follow_up_2 = the one follow-up. The user sends each by hand.
            // D237: the note is the engine's fixed wording filled in by code; the writer produces the other two.
            const input = { ...base, template: engine.templates[engine.config.linkedin_outreach?.template.id ?? ""] ?? "" };
            let output: A18Output;
            try {
              const r = await runWithCritic(A18LinkedInWriter, input, octx, linkedinCritic(cctx, input, runs));
              runs.push(r);
              output = r.output;
              review = { mixed_quality: false, unresolved: [], notes: r.critic.notes ?? [] };
            } catch (e) {
              // D214: a set the reviewer still objects to after two tries is kept for the user to edit, with the reasons.
              // A set that failed the writer's own code checks is never shown (audit A3): that person is skipped.
              const draft = releasableDraft(e, "A18");
              const kept = draft === undefined ? null : A18Output.safeParse(draft);
              if (!(e instanceof AgentNeedsHumanError) || !kept?.success) throw e;
              output = kept.data;
              review = { mixed_quality: true, unresolved: unresolvedReasons(e.reasons), notes: [] };
              await audit(deps.db, campaign.user_id, "outreach.mixed_quality", "contacts", contactId, { reasons: review.unresolved });
            }
            const li = finaliseLinkedIn(output, link);
            subject = null;
            claimIds = output.claim_ids_used;
            const note = connectionNote(noteWording(engine.config), {
              firstName: base.contact.first_name, sender: profile.cv.name, title: latestTitle(profile.cv), company: company.name, audience: contactRole, seed: `${userId}:${contactId}`,
            });
            rows = [{ kind: "initial", body: note }, { kind: "follow_up_1", body: li.message }, { kind: "follow_up_2", body: li.follow_up }];
          } else {
            const angle = engine.config.outreach_angles[0]!;
            const input = { ...base, angle: { id: angle.id, description: angle.description, template: engine.templates[angle.id] ?? "" } };
            const r = await runWithCritic(A12OutreachWriter, input, octx, emailCritic(cctx, input, runs));
            runs.push(r);
            const mail = finaliseEmails(r.output, profile.cv.name, link);
            // Follow-ups keep the exact original subject (D86): Gmail threads on threadId + References/In-Reply-To + matching Subject.
            subject = mail.subject;
            claimIds = r.output.claim_ids_used;
            rows = [{ kind: "initial", body: mail.initial }, { kind: "follow_up_1", body: mail.follow_up_1 }, { kind: "follow_up_2", body: mail.follow_up_2 }];
          }
          for (const row of rows) {
            const { error } = await deps.db.from("outreach_messages").upsert(
              {
                user_company_id: userCompanyId, contact_id: contactId, kind: row.kind, channel: linkedin ? "linkedin" : "email", subject, body: row.body, eligible_at: null,
                status: release ? "draft" : "admin_review", released_to_user: release, claim_ids: claimIds,
                review_json: row.kind === "initial" && review && (review.mixed_quality || review.notes.length) ? (review as never) : null,
              },
              { onConflict: "user_company_id,contact_id,kind" },
            );
            if (error) throw new Error(`save outreach: ${error.message}`);
          }
          draftedCount++;
        } catch (e) {
          if (!(e instanceof AgentNeedsHumanError) && !(e instanceof VendorError && e.errorClass !== "retryable")) throw e;
          lastError = e;
          // The rejected draft is kept with the reasons, so a reviewer rule that misfires can be seen and fixed (V8 rerun).
          await audit(deps.db, campaign.user_id, "outreach.contact_skipped", "contacts", contactId, {
            error: e instanceof Error ? e.message.slice(0, 2000) : String(e),
            ...(e instanceof AgentNeedsHumanError && e.draft !== undefined ? { draft: e.draft } : {}),
          });
        }
      }
      if (!draftedCount && lastError) throw lastError;
      return true;
    });
    if (!drafted) return "stopped";

    // Gate 5: approve, edit or skip each message.
    await setCompany(deps.db, userCompanyId, "await_g5");
    // D211: the other people found at the company are shown at Gate 5 with their profile links only.
    const g5 = await gate(gates, { campaignId: campaign.id, kind: "g5", userCompanyId, data: { otherContactIds: contacts.others } });
    if (!g5 || g5.kind !== "g5") return "stopped";
    await applyG5(deps.db, userCompanyId, g5);

    // Sending: copy-to-send until Phase 4 (SPEC 4.3); approved messages wait for the user's "mark sent".
    await setCompany(deps.db, userCompanyId, "tracking");
    return "tracking";
  } finally {
    await recordAgentRuns(deps.db, { userId, campaignId: campaign.id, engineVersionId: engine.id, traceId: trace.traceId }, runs);
    trace.end();
  }
}

async function writeAssignment(
  deps: WorkflowDeps,
  actx: AgentContext,
  a: {
    userId: string; userCompanyId: string; companyName: string; brief: Brief; synthesis: A8Input["research"]; chosen: { id: string; problem: { statement: string; evidence_claim_ids: string[]; matching_win_id: string; why_credible: string } };
    engine: { id: string; config: EngineConfig; templates: Record<string, string> }; profile: Loaded["profile"]; round: number; release: boolean; runs: AgentResult<unknown>[];
  },
): Promise<true> {
  const win = a.profile.cv.roles.flatMap((r) => r.bullets).find((b) => b.id === a.chosen.problem.matching_win_id);
  const tpl = pickTemplate(a.engine.config, a.round - 1, { seniority: a.profile.cv.seniority, lanes: a.profile.preferences.target_lanes });
  const input: A8Input = {
    company_name: a.companyName, template_id: tpl.id, template: a.engine.templates[tpl.id] ?? "", problem: a.chosen.problem, brief: a.brief, matching_win: { id: win?.id ?? "none", text: win?.text ?? "" },
    strength: strongestCompetency(a.engine.config, a.profile.cv), // D147
    research: a.synthesis ?? null,
  };
  const critic = assignmentCritic({ ...actx, call: { ...actx.call, step: "critic" } }, input, a.runs);
  const writer = assignmentWriterFor(a.engine.config);
  let body;
  let promptVersion = writer.def.promptVersion;
  try {
    const r = await runWithCritic(writer.def, input, { ...actx, call: { ...actx.call, step: "assignment" } }, critic);
    a.runs.push(r);
    // Audit A2, A7: what code took out when the writer's draft failed its code checks twice.
    if (r.repaired?.length) await audit(deps.db, a.userId, "assignment.repaired_by_code", "user_companies", a.userCompanyId, { notes: r.repaired });
    promptVersion = r.promptVersion;
    body = { ...writer.build(input, r.output), review: { mixed_quality: false, unresolved: [], notes: r.critic.notes ?? [] } };
  } catch (e) {
    // D202: a brief the reviewer fails twice is kept as mixed quality with the unresolved points, for the user to judge;
    // the pipeline goes on. A draft that the writer's own code checks rejected stops the company (audit A3): it may
    // hold an invented quote or a changed number, so it is never released.
    const draft = releasableDraft(e, writer.def.id);
    if (!(e instanceof AgentNeedsHumanError) || draft === undefined) throw e;
    body = { ...writer.build(input, draft as never), review: { mixed_quality: true, unresolved: e.reasons, notes: [] } };
    await audit(deps.db, a.userId, "assignment.mixed_quality", "user_companies", a.userCompanyId, { reasons: e.reasons });
  }
  const latest = must(await deps.db.from("assignments").select("version").eq("user_company_id", a.userCompanyId).order("version", { ascending: false }).limit(1).maybeSingle(), "assignments read");
  const version = (latest?.version ?? 0) + 1;
  // Idempotency key render:{doc_id}:{version} is the storage path.
  const path = `${a.userId}/assignments/${a.userCompanyId}/v${version}.pdf`;
  await deps.storage.upload(path, await renderAssignmentPdf(body, { candidateName: a.profile.cv.name, companyName: a.companyName }), "application/pdf");
  must(await deps.db.from("assignments").update({ status: "superseded" }).eq("user_company_id", a.userCompanyId).neq("status", "approved"), "assignments update");
  const { error } = await deps.db.from("assignments").insert({
    user_company_id: a.userCompanyId, version, template_id: tpl.id, body_json: body as never, file_path: path,
    status: a.release ? "ready" : "admin_review", released_to_user: a.release, prompt_version: promptVersion, engine_version_id: a.engine.id,
  });
  if (error) throw new Error(`save assignment: ${error.message}`);
  return true;
}

async function research(
  deps: WorkflowDeps,
  actx: AgentContext,
  company: { id: string; name: string; domain: string; stage: string | null; size: string | null; careers_url: string | null; markets: string[] },
  summary: ReturnType<typeof profileSummary>,
  fn: EngineFunction,
  runs: AgentResult<unknown>[],
  /** pick false: only the company's research is wanted (the problems are already saved, audit P2); no pick is paid for. */
  opts: { pick: boolean } = { pick: true },
): Promise<{ brief: Brief; synthesis: A8Input["research"]; problems: A7Output | null }> {
  const step = (s: string): AgentContext => ({ ...actx, call: { ...actx.call, step: s } });
  const now = deps.now();
  const asOf = now.toISOString().slice(0, 10);
  const cached = await loadCachedBrief(deps.db, company.id);
  const fresh = cached.brief && isBriefFresh(cached.refreshedAt, now);

  if (deps.research) {
    const stored = fresh ? CachedResearch.safeParse((cached.brief as { research?: unknown }).research) : null;
    let brief: Brief;
    let synth: CachedResearch;
    if (stored?.success) {
      brief = Brief.parse(cached.brief);
      synth = stored.data;
    } else {
      const tools = deps.research({ ...actx.call, step: "research:tools" }, asOf, urlFinder(step, company, asOf, runs));
      // Preflight: a full Apify account stops here, before any Claude spend (V8, 2026-10-30).
      const room = await tools.env.apify.accountHeadroomUsd();
      if (room !== null && room < tools.env.apify.capUsd) {
        throw new VendorError(`apify monthly usage limit: $${room.toFixed(2)} left, research needs up to $${tools.env.apify.capUsd}`, "apify", "terminal");
      }
      const r = await runResearchEngine(tools, step, { name: company.name, domain: company.domain, profile: summary, now, sink: runs });
      brief = r.brief;
      synth = {
        engine: "tools-v2",
        symptoms: r.symptoms,
        claim_labels: Object.fromEntries(r.claims.map((c) => [c.id, evidenceLabel(c, company.domain)])),
        claim_types: Object.fromEntries(r.claims.map((c) => [c.id, sourceType(c, company.domain)])),
        absences: r.absences,
      };
      await saveBrief(deps.db, company.id, { ...brief, research: synth }, now);
      // Audit A2: claims the reader wrote that their source does not say, kept for diagnosis (they are in no brief).
      if (r.unsupportedClaims.length && actx.call.userId) {
        await audit(deps.db, actx.call.userId, "research.claims_unsupported", "companies", company.id, { count: r.unsupportedClaims.length, kept: r.claims.length, sample: r.unsupportedClaims.slice(0, 20) });
      }
      // D211: the people found are kept as contacts (source linkedin) for the contacts step.
      await saveCompanyPeople(deps.db, company.id, r.people, now);
      return { brief, synthesis: { symptoms: synth.symptoms, claim_labels: synth.claim_labels, absences: synth.absences }, problems: r.problems };
    }
    // Cached company research (D199, first step): a second user targeting this company within 14 days pays only for
    // the pick against their CV, not for collection and reading.
    if (!opts.pick) return { brief, synthesis: { symptoms: synth.symptoms, claim_labels: synth.claim_labels, absences: synth.absences }, problems: null };
    const a16 = await runAgent(A16PickAndConfirm, { company: { name: company.name, domain: company.domain }, symptoms: synth.symptoms, brief, claim_types: synth.claim_types, profile: summary }, step("research:pick"));
    runs.push(a16);
    return { brief, synthesis: { symptoms: synth.symptoms, claim_labels: synth.claim_labels, absences: synth.absences }, problems: a16.output };
  }

  // Older path (demo mode): A6 web search, then A7.
  let brief: Brief;
  if (fresh) brief = Brief.parse(cached.brief);
  else {
    const r = await runAgent(A6ResearchAnalyst, { company: candidateOf(company), as_of: asOf, function: fn }, step("research"));
    runs.push(r);
    brief = finaliseBrief(r.output, company.domain, now);
    await saveBrief(deps.db, company.id, brief, now);
  }
  if (!opts.pick) return { brief, synthesis: null, problems: null };
  const r = await runAgent(A7ProblemFinder, { brief, profile: summary }, step("problems"));
  runs.push(r);
  return { brief, synthesis: null, problems: r.output };
}

/**
 * The reviewer's reasons as a list. runWithCritic joins them into one string ("critic failed twice: a; b"); graded
 * reasons start with "[id]" or "Minor (optional): [id]", which is where the string is split.
 */
export function unresolvedReasons(reasons: string[]): string[] {
  return reasons.flatMap((r) => r.replace(/^critic failed twice: /, "").split(/; (?=\[|Minor \(optional\): \[)/)).map((r) => r.trim()).filter(Boolean);
}

/** A problem picked for this company and CV, as saved: its id, the pick, and the claims behind it. */
interface SavedProblem {
  id: string;
  problem: { statement: string; evidence_claim_ids: string[]; matching_win_id: string; why_credible: string };
  claims: Claim[];
}

/**
 * Audit P2 checkpoint: the problems already saved for this company and CV, in the order they were picked. A run that
 * starts again uses these instead of picking again: new rows would get new ids, and a Gate 3 decision that names an
 * old id would fall back to the first problem. `why_credible` is not stored; it is empty on a replay.
 */
async function loadSavedProblems(db: Db, userCompanyId: string): Promise<SavedProblem[]> {
  const rows = must(
    await db.from("user_problem_fits").select("problem_statement_id, matching_win_id, problem_statements!inner(statement, evidence_json)").eq("user_company_id", userCompanyId).order("created_at").order("id"),
    "user_problem_fits read",
  );
  return (rows ?? []).map((r) => {
    const ps = r.problem_statements as unknown as { statement: string; evidence_json: unknown };
    const claims = Claim.array().parse(ps.evidence_json ?? []);
    return { id: r.problem_statement_id, problem: { statement: ps.statement, evidence_claim_ids: claims.map((c) => c.id), matching_win_id: r.matching_win_id ?? "", why_credible: "" }, claims };
  });
}

/** Saves the picked problems with their evidence. An empty list means not enough public evidence (audited). */
async function saveProblems(
  deps: WorkflowDeps,
  who: { userId: string; userCompanyId: string; companyId: string; fn: EngineFunction },
  brief: Brief,
  out: A7Output,
): Promise<SavedProblem[]> {
  if (out.insufficient_public_evidence) {
    await audit(deps.db, who.userId, "stage.insufficient_evidence", "user_companies", who.userCompanyId, { missing: out.missing_evidence });
    return [];
  }
  const saved: SavedProblem[] = [];
  for (const p of out.problems) {
    const evidence = brief.claims.filter((c) => p.evidence_claim_ids.includes(c.id));
    const ps = ok(
      await deps.db.from("problem_statements").insert({ company_id: who.companyId, function: who.fn, statement: p.statement, evidence_json: evidence as never }).select("id").single(),
      "save problem",
    );
    must(await deps.db.from("user_problem_fits").insert({ user_company_id: who.userCompanyId, problem_statement_id: ps.id, matching_win_id: p.matching_win_id }), "user_problem_fits insert");
    saved.push({ id: ps.id, problem: p, claims: evidence });
  }
  return saved;
}

/** The title of the job the person holds now, or failing that the first one on the CV (CVs list the latest first). */
export function latestTitle(cv: { roles: { title: string; end: string | null }[] }): string | null {
  return (cv.roles.find((r) => r.end === "present") ?? cv.roles[0])?.title ?? null;
}

/**
 * Audit P2 checkpoint: the gate a stage opens when its work is done (Gate 3 per round, Gate 4, Gate 5), whether it is
 * still waiting or already decided; null when the stage has not finished. `data` is what the gate was opened with.
 */
async function openedGate(db: Db, userCompanyId: string, kind: "g3" | "g4" | "g5", round = 1): Promise<{ status: string; data: unknown } | null> {
  const rows = must(await db.from("gates").select("status, data_json, created_at").eq("user_company_id", userCompanyId).eq("kind", kind).in("status", ["waiting", "decided"]).order("created_at"), "gates read") ?? [];
  // Gate 3 is opened once per round; the round is in its data. A gate opened before rounds were recorded is round 1.
  const mine = kind === "g3" ? rows.filter((g) => ((g.data_json as { round?: number } | null)?.round ?? 1) === round) : rows;
  const g = mine[mine.length - 1];
  return g ? { status: g.status, data: g.data_json } : null;
}

/** D211: the chosen problem and its evidence, when Gate 4 is already decided for this company; null otherwise. */
async function resumeAtContacts(db: Db, userCompanyId: string): Promise<{ statement: string; claims: Claim[] } | null> {
  const g4 = must(await db.from("gates").select("id").eq("user_company_id", userCompanyId).eq("kind", "g4").eq("status", "decided").limit(1), "gates read");
  if (!g4?.length) return null;
  const uc = found(await db.from("user_companies").select("selected_problem_id").eq("id", userCompanyId).single(), "user_companies read");
  if (!uc?.selected_problem_id) return null;
  const ps = ok(await db.from("problem_statements").select("statement, evidence_json").eq("id", uc.selected_problem_id).single(), "load selected problem");
  return { statement: ps.statement, claims: Claim.array().parse(ps.evidence_json ?? []) };
}

/**
 * The people saved for a company (D211). When none are saved and research tools are available, the people list is
 * looked up on its own: the company page, its people and recruiters. No research is run again.
 */
async function companyPeopleFor(deps: WorkflowDeps, call: CallContext, company: { id: string; name: string; domain: string }, who: { userId: string; userCompanyId: string }): Promise<LinkedInPerson[]> {
  const now = deps.now();
  const saved = await loadCompanyPeople(deps.db, company.id, now);
  if (saved.length || !deps.research) return saved;
  const tools = deps.research({ ...call, step: "contacts:people" }, now.toISOString().slice(0, 10), undefined);
  const found = await lookupPeople(tools, company.name, company.domain);
  await saveCompanyPeople(deps.db, company.id, found.people, now);
  await audit(deps.db, who.userId, "contacts.people_lookup", "user_companies", who.userCompanyId, { people: found.people.length, note: found.note, apify_usd: found.costUsd });
  return loadCompanyPeople(deps.db, company.id, now);
}

async function applyG5(db: Db, userCompanyId: string, g5: Extract<GateDecision, { kind: "g5" }>): Promise<void> {
  for (const m of g5.messages) {
    const status = m.action === "approve" ? "approved" : "skipped";
    // Only a message still waiting for this decision changes (audit P2): replaying a decided Gate 5 must not put a
    // sent or scheduled message back to "approved", which would send it again.
    must(await db.from("outreach_messages").update({ status }).eq("id", m.messageId).eq("user_company_id", userCompanyId).in("status", ["draft", "admin_review"]), "outreach_messages update");
    // Follow-ups for a skipped contact are cancelled too.
    if (status === "skipped") {
      const data = found(await db.from("outreach_messages").select("contact_id").eq("id", m.messageId).single(), "outreach_messages read");
      if (data) must(await db.from("outreach_messages").update({ status: "cancelled" }).eq("user_company_id", userCompanyId).eq("contact_id", data.contact_id).neq("kind", "initial"), "outreach_messages update");
    }
  }
}

function candidateOf(c: { name: string; domain: string; stage: string | null; size: string | null; careers_url: string | null; markets: string[] }) {
  return {
    name: c.name, domain: c.domain, stage: (c.stage as never) ?? null, industry: "unknown", hq_country: null, markets: c.markets as ("US" | "IN")[],
    size: c.size, careers_url: c.careers_url, description: "", product_surface_urls: [`https://${c.domain}`], discovery_source: "cache",
  };
}


/**
 * Final failure of a run after all retries (Trigger.dev onFailure). Makes it visible to user and admin (SPEC 2
 * durability) and counts toward the failed_step_rate alert (SPEC 17).
 */
export async function recordRunFailure(db: Db, ops: OpsAlerter, a: { campaignId?: string; userCompanyId?: string; error: unknown }): Promise<void> {
  const message = a.error instanceof Error ? a.error.message : String(a.error);
  let userId: string | null = null;
  let campaignId = a.campaignId ?? null;
  if (a.userCompanyId) {
    const data = must(await db.from("user_companies").select("campaign_id, campaigns!inner(user_id)").eq("id", a.userCompanyId).maybeSingle(), "user_companies read");
    campaignId = data?.campaign_id ?? campaignId;
    userId = (data?.campaigns as unknown as { user_id: string } | undefined)?.user_id ?? null;
    must(await db.from("user_companies").update({ status: "failed" }).eq("id", a.userCompanyId), "user_companies update");
  } else if (campaignId) {
    const data = must(await db.from("campaigns").select("user_id, state").eq("id", campaignId).maybeSingle(), "campaigns read");
    userId = data?.user_id ?? null;
    // Audit P5: the campaign's own run failed after its retries. Say so, and keep the state it was in. The filter
    // on the old state makes a second report a no-op, so resume_state is not overwritten with "failed".
    if (data && data.state !== "closed" && data.state !== "failed") {
      const { error } = await db.from("campaigns").update({ state: "failed", resume_state: data.state }).eq("id", campaignId).eq("state", data.state);
      if (error) throw new Error(`mark campaign failed: ${error.message}`);
    }
  }
  must(await db.from("audit_log").insert({ actor_id: null, subject_user_id: userId, action: "stage.failed", entity: a.userCompanyId ? "user_companies" : "campaigns", entity_id: a.userCompanyId ?? campaignId, after_json: { error: message.slice(0, 500) } as never }), "audit_log insert");
  await ops.send({ level: "warning", kind: "run_failed", title: `${a.userCompanyId ? "Company pipeline" : "Campaign"} failed after retries`, details: { campaignId, userCompanyId: a.userCompanyId ?? null, error: message.slice(0, 300) } });
}

/** D158: one unguessable brief token per company in the user's list, created once (safe to call again). */
export async function ensureBriefToken(db: Db, userCompanyId: string): Promise<string> {
  must(await db.from("user_companies").update({ brief_token: newBriefToken() }).eq("id", userCompanyId).is("brief_token", null), "user_companies update");
  const row = ok(await db.from("user_companies").select("brief_token").eq("id", userCompanyId).single(), "load brief token");
  if (!row.brief_token) throw new Error("brief token not set");
  return row.brief_token;
}
