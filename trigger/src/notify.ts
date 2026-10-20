// User notifications (SPEC 4.2, BUILD_PLAN 2.6): gate-ready emails, 24 h and 72 h reminders, daily digest.
// One daily digest, no push spam (SPEC 19). Plain copy, no em dashes.
// Concierge hold (C5, D136): a company gate (Gates 3 to 5) of a concierge user is held until an admin releases its
// drafts. A held gate has no ready_at, so it gets no gate-ready email, no reminder and no digest line; release sets
// ready_at and sends one "ready" email (sendDraftsReady). Reminders count from ready_at, not from when the gate opened.
import { idempotencyKey } from "@app/core";
import { PRODUCT_NAME } from "@app/core/config";
import type { Db } from "@app/integrations/db";
import type { ResendAdapter } from "@app/integrations/resend";
import { COMPANY_GATES, type GateKind } from "@app/schemas";
import type { GateNotifier } from "./gate";

const WHAT: Record<GateKind, string> = {
  g1: "Confirm your profile so we can start",
  g2: "Your shortlist is ready to review",
  g3: "An assignment is ready to review",
  g4: "Roles and a tailored CV are ready",
  g5: "Emails are ready for your approval",
};

async function emailOf(db: Db, userId: string): Promise<string | null> {
  const { data } = await db.from("profiles").select("email").eq("user_id", userId).single();
  return data?.email ?? null;
}

export function gateNotifier(db: Db, resend: ResendAdapter, appUrl: string): GateNotifier {
  return {
    async gateReady({ campaignId, kind, userCompanyId }) {
      const { data: c } = await db.from("campaigns").select("user_id").eq("id", campaignId).single();
      if (!c) return;
      if (COMPANY_GATES.includes(kind)) {
        const { data: p } = await db.from("profiles").select("concierge").eq("user_id", c.user_id).single();
        if (p?.concierge) return; // held: drafts are in admin review (workflow.ts, release = !concierge)
      }
      let ready = db.from("gates").update({ ready_at: new Date().toISOString() }).eq("campaign_id", campaignId).eq("kind", kind).eq("status", "waiting").is("ready_at", null);
      ready = userCompanyId ? ready.eq("user_company_id", userCompanyId) : ready.is("user_company_id", null);
      const { error } = await ready;
      if (error) throw new Error(`gate ready_at: ${error.message}`);
      const to = await emailOf(db, c.user_id);
      if (!to) return;
      await resend.send(
        { to, subject: `${PRODUCT_NAME}: ${WHAT[kind]}`, text: `${WHAT[kind]}.\n\nOpen ${appUrl}/app to review.\n\nNothing is sent without your approval.`, idempotencyKey: `gate-ready:${campaignId}:${kind}:${userCompanyId ?? "campaign"}` },
        { userId: c.user_id, campaignId, step: "notify" },
      );
    },
  };
}

/** Hourly: reminder at 24 h, second reminder at 72 h with the number of drafts going stale (SPEC 4.2). */
export async function sendGateReminders(db: Db, resend: ResendAdapter, appUrl: string, now = new Date()): Promise<{ first: number; second: number }> {
  const h = (n: number) => new Date(now.getTime() - n * 3_600_000).toISOString();
  const { data: gates } = await db
    .from("gates")
    .select("id, kind, campaign_id, ready_at, reminded_24h_at, reminded_72h_at, campaigns!inner(user_id)")
    .eq("status", "waiting")
    .not("ready_at", "is", null)
    .lte("ready_at", h(24));
  let first = 0, second = 0;
  for (const g of gates ?? []) {
    const userId = (g.campaigns as unknown as { user_id: string }).user_id;
    const to = await emailOf(db, userId);
    if (!to) continue;
    const ctx = { userId, campaignId: g.campaign_id, step: "reminder" };
    if (g.ready_at! <= h(72) && !g.reminded_72h_at) {
      const { count } = await db.from("outreach_messages").select("id, user_companies!inner(campaign_id)", { count: "exact", head: true }).eq("user_companies.campaign_id", g.campaign_id).in("status", ["draft", "approved"]);
      await resend.send({ to, subject: `${PRODUCT_NAME}: still waiting for you`, text: `${WHAT[g.kind as GateKind]}. ${count ?? 0} draft(s) are getting older. After 7 days your search pauses; nothing is sent.\n\n${appUrl}/app`, idempotencyKey: `reminder72:${g.id}` }, ctx);
      await db.from("gates").update({ reminded_72h_at: now.toISOString() }).eq("id", g.id);
      second++;
    } else if (!g.reminded_24h_at) {
      await resend.send({ to, subject: `${PRODUCT_NAME}: a step needs you`, text: `${WHAT[g.kind as GateKind]}.\n\n${appUrl}/app`, idempotencyKey: `reminder24:${g.id}` }, ctx);
      await db.from("gates").update({ reminded_24h_at: now.toISOString() }).eq("id", g.id);
      first++;
    }
  }
  return { first, second };
}

/** Daily digest: steps waiting, sends without a recorded outcome, follow-ups now allowed. */
export async function sendDailyDigests(db: Db, resend: ResendAdapter, appUrl: string, now = new Date()): Promise<number> {
  const { data: campaigns } = await db.from("campaigns").select("id, user_id").in("state", ["await_g2", "active", "paused"]);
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
      awaitingOutcome ? `${awaitingOutcome} sent email(s) have no reply recorded. If someone replied, tap "Got a reply" so your reply rate stays accurate.` : null,
      followUpsDue ? `${followUpsDue} follow-up(s) can go out if there was no reply.` : null,
    ].filter(Boolean);
    await resend.send({ to, subject: `${PRODUCT_NAME}: your daily update`, text: `${lines.join("\n")}\n\n${appUrl}/app`, idempotencyKey: `digest:${c.id}:${now.toISOString().slice(0, 10)}` }, { userId: c.user_id, campaignId: c.id, step: "digest" });
    sent++;
  }
  return sent;
}

/** One email when an admin releases held drafts (C5). Task "drafts-ready", started by the admin release action. */
export async function sendDraftsReady(db: Db, resend: ResendAdapter, appUrl: string, gateId: string): Promise<boolean> {
  const { data: g } = await db
    .from("gates")
    .select("id, kind, campaign_id, status, ready_at, campaigns!inner(user_id), user_companies(companies(name))")
    .eq("id", gateId)
    .single();
  if (!g || g.status !== "waiting" || !g.ready_at) return false;
  const userId = (g.campaigns as unknown as { user_id: string }).user_id;
  const company = (g.user_companies as unknown as { companies: { name: string } } | null)?.companies.name;
  const to = await emailOf(db, userId);
  if (!to) return false;
  const what = WHAT[g.kind as GateKind];
  await resend.send(
    { to, subject: `${PRODUCT_NAME}: ${what}${company ? ` for ${company}` : ""}`, text: `${what}${company ? ` for ${company}` : ""}. Our team has reviewed it.\n\nOpen ${appUrl}/app to review.\n\nNothing is sent without your approval.`, idempotencyKey: idempotencyKey.draftsReady(g.id) },
    { userId, campaignId: g.campaign_id, step: "notify" },
  );
  return true;
}
