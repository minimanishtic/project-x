// User notifications (SPEC 4.2, D165): Gate 1 and 2 ready emails, one 24 h reminder per user, daily digest.
// Gates 3 to 5 send no email of their own: they wait in the review queue on /app (D165), so 15 companies with
// three company gates each never turn into dozens of emails (SPEC 19: one daily digest, no push spam). Plain copy, no em dashes.
// Concierge hold (C5, D136): a company gate (Gates 3 to 5) of a concierge user is held until an admin releases its
// drafts. A held gate has no ready_at, so it gets no reminder and no digest line; release sets ready_at and sends one
// "ready" email (sendDraftsReady). Reminders count from ready_at, not from when the gate opened.
import { idempotencyKey } from "@app/core";
import { PRODUCT_NAME } from "@app/core/config";
import type { Db } from "@app/integrations/db";
import type { OpsAlerter } from "@app/integrations/ops";
import type { ResendAdapter } from "@app/integrations/resend";
import { COMPANY_GATES, type GateKind } from "@app/schemas";
import type { GateNotifier } from "./gate";
import { found, must, soft } from "@app/integrations/db";

/** D167: v1 never sends outreach for the user. */
export const NEVER_SENDS = `${PRODUCT_NAME} never sends outreach. Only you do.`;

const QUEUE_LABEL: Record<GateKind, string> = {
  g1: "Confirm your profile",
  g2: "Review your shortlist",
  g3: "Review a brief",
  g4: "Approve roles and a CV",
  g5: "Approve emails",
};

const WHAT: Record<GateKind, string> = {
  g1: "Confirm your profile so we can start",
  g2: "Your shortlist is ready to review",
  g3: "An assignment is ready to review",
  g4: "Roles and a tailored CV are ready",
  g5: "Emails are ready for your approval",
};

async function emailOf(db: Db, userId: string): Promise<string | null> {
  const data = found(await db.from("profiles").select("email").eq("user_id", userId).single(), "profiles read");
  return data?.email ?? null;
}

/**
 * The gate itself is shown in the app (/app review queue), so its email is best effort: a refused or failed send is
 * recorded and alerted, and the campaign goes on (V8, 2026-10-30: Resend refused the Gate 1 email with 403 and the
 * whole campaign run failed).
 */
export function gateNotifier(db: Db, resend: ResendAdapter, appUrl: string, ops?: OpsAlerter): GateNotifier {
  return {
    async gateReady({ campaignId, kind, userCompanyId }) {
      const c = found(await db.from("campaigns").select("user_id").eq("id", campaignId).single(), "campaigns read");
      if (!c) return;
      if (COMPANY_GATES.includes(kind)) {
        const p = found(await db.from("profiles").select("concierge").eq("user_id", c.user_id).single(), "profiles read");
        if (p?.concierge) return; // held: drafts are in admin review (workflow.ts, release = !concierge)
      }
      let ready = db.from("gates").update({ ready_at: new Date().toISOString() }).eq("campaign_id", campaignId).eq("kind", kind).eq("status", "waiting").is("ready_at", null);
      ready = userCompanyId ? ready.eq("user_company_id", userCompanyId) : ready.is("user_company_id", null);
      const { error } = await ready;
      if (error) throw new Error(`gate ready_at: ${error.message}`);
      if (COMPANY_GATES.includes(kind)) return; // D165: company gates wait in the review queue, no email of their own
      const to = await emailOf(db, c.user_id);
      if (!to) return;
      try {
        await resend.send(
          { to, subject: `${PRODUCT_NAME}: ${WHAT[kind]}`, text: `${WHAT[kind]}.\n\nOpen ${appUrl}/app to review.\n\n${NEVER_SENDS}`, idempotencyKey: `gate-ready:${campaignId}:${kind}:${userCompanyId ?? "campaign"}` },
          { userId: c.user_id, campaignId, step: "notify" },
        );
      } catch (e) {
        const error = (e instanceof Error ? e.message : String(e)).slice(0, 300);
        soft(await db.from("audit_log").insert({ actor_id: null, subject_user_id: c.user_id, action: "notify.failed", entity: "campaigns", entity_id: campaignId, after_json: { kind, error } }), "audit_log insert");
        await ops?.send({ level: "warning", kind: "notify_failed", title: `Gate ${kind} email failed; the gate is open in the app`, details: { campaignId, error } });
      }
    },
  };
}

const waited = (readyAt: string, now: Date) => {
  const days = Math.max(1, Math.floor((now.getTime() - Date.parse(readyAt)) / 86_400_000));
  return days === 1 ? "1 day" : `${days} days`;
};

/**
 * Hourly scan, at most one email per user per day (D165): one reminder listing every step that has waited more than
 * 24 hours and was not reminded yet. Each step is reminded once; there is no second (72 h) reminder.
 */
export async function sendGateReminders(db: Db, resend: ResendAdapter, appUrl: string, now = new Date()): Promise<{ users: number; steps: number }> {
  const h = (n: number) => new Date(now.getTime() - n * 3_600_000).toISOString();
  const gates = must(await db
    .from("gates")
    .select("id, kind, campaign_id, ready_at, campaigns!inner(user_id), user_companies(companies(name))")
    .eq("status", "waiting")
    .not("ready_at", "is", null)
    .is("reminded_24h_at", null)
    .lte("ready_at", h(24))
    .order("ready_at", { ascending: true }), "gates read");
  const byUser = new Map<string, NonNullable<typeof gates>>();
  for (const g of gates ?? []) {
    const userId = (g.campaigns as unknown as { user_id: string }).user_id;
    byUser.set(userId, [...(byUser.get(userId) ?? []), g]);
  }
  let users = 0, steps = 0;
  for (const [userId, mine] of byUser) {
    const { count: recent, error: recentError } = await db
      .from("gates")
      .select("id, campaigns!inner(user_id)", { count: "exact", head: true })
      .eq("campaigns.user_id", userId)
      .gt("reminded_24h_at", h(24));
    // A failed count must not read as "not reminded yet": that would send a second reminder.
    if (recentError) throw new Error(`gates count: ${recentError.message}`);
    if (recent) continue; // already reminded in the last 24 hours; these steps go in the next one
    const to = await emailOf(db, userId);
    if (!to) continue;
    const lines = mine.map((g) => {
      const company = (g.user_companies as unknown as { companies: { name: string } } | null)?.companies.name;
      return `- ${QUEUE_LABEL[g.kind as GateKind]}${company ? ` for ${company}` : ""} (waiting ${waited(g.ready_at!, now)})`;
    });
    const subject = mine.length === 1 ? `${PRODUCT_NAME}: a step needs you` : `${PRODUCT_NAME}: ${mine.length} steps need you`;
    await resend.send(
      { to, subject, text: `Waiting for you:\n${lines.join("\n")}\n\nEverything is in your review queue: ${appUrl}/app\n\n${NEVER_SENDS}`, idempotencyKey: `reminder:${userId}:${now.toISOString().slice(0, 10)}` },
      { userId, campaignId: mine[0]!.campaign_id, step: "reminder" },
    );
    must(await db.from("gates").update({ reminded_24h_at: now.toISOString() }).in("id", mine.map((g) => g.id)), "gates update");
    users++;
    steps += mine.length;
  }
  return { users, steps };
}

/** Daily digest: steps waiting, sends without a recorded outcome, follow-ups now allowed. */
export async function sendDailyDigests(db: Db, resend: ResendAdapter, appUrl: string, now = new Date()): Promise<number> {
  const campaigns = must(await db.from("campaigns").select("id, user_id").in("state", ["await_g2", "active", "paused"]), "campaigns read");
  let sent = 0;
  for (const c of campaigns ?? []) {
    const [{ count: waiting }, { data: msgs }] = await Promise.all([
      db.from("gates").select("id", { count: "exact", head: true }).eq("campaign_id", c.id).eq("status", "waiting").not("ready_at", "is", null),
      db.from("outreach_messages").select("kind, status, reply_type, eligible_at, user_companies!inner(campaign_id)").eq("user_companies.campaign_id", c.id).eq("released_to_user", true),
    ]);
    const awaitingOutcome = (msgs ?? []).filter((m) => m.kind === "initial" && m.status === "sent" && !m.reply_type).length;
    const followUpsDue = (msgs ?? []).filter((m) => m.kind !== "initial" && m.status === "draft" && m.eligible_at && Date.parse(m.eligible_at) <= now.getTime()).length;
    if (!waiting && !awaitingOutcome && !followUpsDue) continue;
    const to = await emailOf(db, c.user_id);
    if (!to) continue;
    const lines = [
      waiting ? `${waiting} step(s) need you.` : null,
      awaitingOutcome ? `${awaitingOutcome} sent email(s) have no reply recorded. If someone replied, tap "Got a reply" so your count stays accurate.` : null,
      followUpsDue ? `${followUpsDue} follow-up(s) can go out if there was no reply.` : null,
    ].filter(Boolean);
    await resend.send({ to, subject: `${PRODUCT_NAME}: your daily update`, text: `${lines.join("\n")}\n\n${appUrl}/app`, idempotencyKey: `digest:${c.id}:${now.toISOString().slice(0, 10)}` }, { userId: c.user_id, campaignId: c.id, step: "digest" });
    sent++;
  }
  return sent;
}

/** One email when an admin releases held drafts (C5). Task "drafts-ready", started by the admin release action. */
export async function sendDraftsReady(db: Db, resend: ResendAdapter, appUrl: string, gateId: string): Promise<boolean> {
  const g = found(await db
    .from("gates")
    .select("id, kind, campaign_id, status, ready_at, campaigns!inner(user_id), user_companies(companies(name))")
    .eq("id", gateId)
    .single(), "gates read");
  if (!g || g.status !== "waiting" || !g.ready_at) return false;
  const userId = (g.campaigns as unknown as { user_id: string }).user_id;
  const company = (g.user_companies as unknown as { companies: { name: string } } | null)?.companies.name;
  const to = await emailOf(db, userId);
  if (!to) return false;
  const what = WHAT[g.kind as GateKind];
  await resend.send(
    { to, subject: `${PRODUCT_NAME}: ${what}${company ? ` for ${company}` : ""}`, text: `${what}${company ? ` for ${company}` : ""}. Our team has reviewed it.\n\nOpen ${appUrl}/app to review.\n\n${NEVER_SENDS}`, idempotencyKey: idempotencyKey.draftsReady(g.id) },
    { userId, campaignId: g.campaign_id, step: "notify" },
  );
  return true;
}
