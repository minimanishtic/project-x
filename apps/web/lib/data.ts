// User-scoped server data access. Global tables (companies, signals, contacts) are closed to clients by RLS, so pages
// read them here with the secret key and an explicit owner filter. Contact emails are revealed only from Gate 5 on.
import type { Db } from "@app/integrations/db";
import { OutreachReview } from "@app/schemas";
import { must } from "@app/integrations/db";

export const EMAIL_VISIBLE_STATUSES = ["await_g5", "sending", "tracking", "done"];

export async function currentCampaign(db: Db, userId: string) {
  const data = must(await db
    .from("campaigns")
    .select("id, state, paused_reason, counters_json, created_at")
    .eq("user_id", userId)
    .neq("state", "closed")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle(), "campaigns read");
  return data;
}

export async function waitingGates(db: Db, campaignId: string) {
  const data = must(await db.from("gates").select("id, kind, user_company_id, created_at, ready_at").eq("campaign_id", campaignId).eq("status", "waiting").order("created_at"), "gates read");
  return data ?? [];
}

/** The newest gate of one kind for a company, whatever its status. Used to tell "decided, not applied yet". */
export async function latestGate(db: Db, userCompanyId: string, kind: string): Promise<{ status: string; decided_at: string | null } | null> {
  return must(await db.from("gates").select("status, decided_at").eq("user_company_id", userCompanyId).eq("kind", kind).order("created_at", { ascending: false }).limit(1).maybeSingle(), "gates read");
}

export interface OwnedCompany {
  id: string;
  status: string;
  fit_score: number | null;
  why_you: string | null;
  fit: { criteria: { id: string; score: number; weight: number; reason: string }[]; fit_score: number; band: string } | null;
  company: { id: string; name: string; domain: string; stage: string | null; size: string | null; brief: { claims?: { id: string; section: string; text: string; source_url: string; observed_at: string }[]; verdict?: string; limited_sources?: boolean } | null };
  campaignId: string;
  /** D164: role check from the shortlist. Null for companies shortlisted before it existed. */
  roleCheck: { status: "open" | "none" | "unknown"; postings: { title: string; url: string }[] } | null;
  selectedProblemId: string | null;
  /** Why the pipeline stopped this company on purpose (status "stopped"); null otherwise. */
  stopReason: string | null;
  /** True while the company's cycle is paused or has failed: its running steps are not running. */
  campaignPaused: boolean;
}

export async function ownedCompanies(db: Db, userId: string, campaignId: string): Promise<OwnedCompany[]> {
  const data = must(await db
    .from("user_companies")
    .select("id, status, stop_reason, fit_score, why_you, fit_breakdown_json, selected_problem_id, role_check, role_check_json, campaign_id, campaigns!inner(user_id, state), companies!inner(id, name, domain, stage, size, brief_json)")
    .eq("campaign_id", campaignId)
    .eq("campaigns.user_id", userId)
    .order("fit_score", { ascending: false }), "user_companies read");
  return (data ?? []).map(toOwned);
}

export async function ownedCompany(db: Db, userId: string, userCompanyId: string): Promise<OwnedCompany | null> {
  const data = must(await db
    .from("user_companies")
    .select("id, status, stop_reason, fit_score, why_you, fit_breakdown_json, selected_problem_id, role_check, role_check_json, campaign_id, campaigns!inner(user_id, state), companies!inner(id, name, domain, stage, size, brief_json)")
    .eq("id", userCompanyId)
    .eq("campaigns.user_id", userId)
    .maybeSingle(), "user_companies read");
  return data ? toOwned(data) : null;
}

function toOwned(r: Record<string, unknown>): OwnedCompany {
  const c = r.companies as { id: string; name: string; domain: string; stage: string | null; size: string | null; brief_json: OwnedCompany["company"]["brief"] };
  return {
    id: r.id as string,
    status: r.status as string,
    fit_score: r.fit_score as number | null,
    why_you: r.why_you as string | null,
    fit: r.fit_breakdown_json as OwnedCompany["fit"],
    company: { id: c.id, name: c.name, domain: c.domain, stage: c.stage, size: c.size, brief: c.brief_json },
    campaignId: r.campaign_id as string,
    selectedProblemId: r.selected_problem_id as string | null,
    stopReason: (r.stop_reason as string | null) ?? null,
    campaignPaused: ["paused", "failed"].includes((r.campaigns as { state?: string } | null)?.state ?? ""),
    roleCheck: r.role_check
      ? { status: r.role_check as "open" | "none" | "unknown", postings: ((r.role_check_json as { postings?: { title: string; url: string }[] } | null)?.postings ?? []) }
      : null,
  };
}

export async function topSignals(db: Db, companyId: string, n = 3) {
  const data = must(await db.from("company_signals").select("type, value_json, source_url, observed_at").eq("company_id", companyId).order("observed_at", { ascending: false }).limit(n), "company_signals read");
  return data ?? [];
}

export async function problemsFor(db: Db, userCompanyId: string) {
  const data = must(await db.from("user_problem_fits").select("id, matching_win_id, problem_statements!inner(id, statement, evidence_json)").eq("user_company_id", userCompanyId), "user_problem_fits read");
  return (data ?? []).map((f) => {
    const p = f.problem_statements as unknown as { id: string; statement: string; evidence_json: { source_url: string; observed_at: string; text: string }[] };
    return { id: p.id, statement: p.statement, evidence: p.evidence_json, matchingWinId: f.matching_win_id };
  });
}

/** Only released assignments are shown (concierge hold, SPEC 4.3). */
export async function releasedAssignment(db: Db, userCompanyId: string) {
  const data = must(await db
    .from("assignments")
    .select("id, version, status, file_path, body_json")
    .eq("user_company_id", userCompanyId)
    .eq("released_to_user", true)
    .neq("status", "superseded")
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle(), "assignments read");
  return data;
}

export async function rolesWithCvs(db: Db, userId: string, companyId: string) {
  const data = must(await db.from("roles").select("id, title, url, location, source, tailored_cvs(id, status, pdf_path, docx_path, user_id, released_to_user)").eq("company_id", companyId), "roles read");
  return (data ?? [])
    .map((r) => ({ ...r, cvs: (r.tailored_cvs as unknown as { id: string; status: string; pdf_path: string | null; docx_path: string | null; user_id: string; released_to_user: boolean }[]).filter((c) => c.user_id === userId && c.released_to_user) }))
    .filter((r) => r.cvs.length > 0);
}

/** Drafts and contacts for Gate 5. Emails and LinkedIn profile links only when the company has reached Gate 5. */
export async function outreachFor(db: Db, userId: string, uc: OwnedCompany) {
  const data = must(await db
    .from("outreach_messages")
    .select("id, kind, status, subject, body, sent_at, reply_type, eligible_at, followup_confirmed_at, contact_id, send_via, send_error, channel, review_json, with_note, contacts!inner(name, title, email, linkedin_url)")
    .eq("user_company_id", uc.id)
    .eq("released_to_user", true)
    // A fixed order of people: without one, a card moved on the page whenever its message was updated ("I sent it").
    .order("kind")
    .order("created_at")
    .order("id"), "outreach_messages read");
  const reveal = EMAIL_VISIBLE_STATUSES.includes(uc.status);
  return (data ?? []).map((m) => {
    const c = m.contacts as unknown as { name: string; title: string; email: string | null; linkedin_url: string | null };
    // D214: the reviewer's verdict on the set, kept on its first message. A shape we do not know is ignored.
    const review = OutreachReview.safeParse(m.review_json);
    return { ...m, contacts: undefined, review_json: undefined, review: review.success ? review.data : null, contact: { name: c.name, title: c.title, email: reveal ? c.email : null, linkedin_url: reveal ? c.linkedin_url : null } };
  });
}

/**
 * D211: the other people research found at this company, listed on its Gate 5 (gates.data_json.otherContactIds) and
 * shown with their LinkedIn profile links only. Like contact details, nothing is returned before Gate 5.
 */
export async function otherPeopleFor(db: Db, uc: OwnedCompany): Promise<{ name: string; title: string; linkedin_url: string }[]> {
  if (!EMAIL_VISIBLE_STATUSES.includes(uc.status)) return [];
  const gate = must(await db.from("gates").select("data_json").eq("user_company_id", uc.id).eq("kind", "g5").order("created_at", { ascending: false }).limit(1).maybeSingle(), "gates read");
  const listed = (gate?.data_json as { otherContactIds?: unknown } | null)?.otherContactIds;
  const ids = Array.isArray(listed) ? listed.filter((x): x is string => typeof x === "string") : [];
  if (!ids.length) return [];
  const data = must(await db.from("contacts").select("name, title, linkedin_url").in("id", ids).eq("company_id", uc.company.id).eq("source", "linkedin").order("created_at"), "contacts read");
  return (data ?? []).flatMap((c) => (c.linkedin_url ? [{ name: c.name, title: c.title, linkedin_url: c.linkedin_url }] : []));
}

/** True when the user's Gmail is connected and can send (BUILD_PLAN 4.7). */
export async function gmailConnected(db: Db, userId: string): Promise<boolean> {
  const data = must(await db.from("mailboxes").select("status").eq("user_id", userId).maybeSingle(), "mailboxes read");
  return data?.status === "connected";
}
