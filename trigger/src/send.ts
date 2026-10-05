// Gmail send dispatcher (BUILD_PLAN 4.2 to 4.6). Runs every few minutes as a single-concurrency scheduled task, so
// each mailbox sends at most one email per tick (concurrency 1 per mailbox). Zero duplicates by construction:
//   1. a row is claimed with a conditional update approved -> sending (copy-to-send uses the same guard);
//   2. Gmail is called once, never retried inside the call;
//   3. an unknown outcome (timeout, 5xx) parks the row in send_unknown for the user to confirm, never resent (D80).
import { OPT_OUT_LINE, PRODUCT_NAME, canSendNow, recipientTimezone } from "@app/core";
import { globalSendPaused, sendTimeCheck, type Db } from "@app/integrations/db";
import { MailboxRevokedError, SendRejectedError, messageIdFor, type GmailAdapter } from "@app/integrations/gmail";
import type { ResendAdapter } from "@app/integrations/resend";

export interface SendDeps {
  db: Db;
  gmail: Pick<GmailAdapter, "send">;
  resend: Pick<ResendAdapter, "send">;
  appUrl: string;
  now: () => Date;
  log?: (line: string) => void;
  /** Google OAuth app still in "Testing" status: refresh tokens expire after 7 days, so the reconnect email says so. */
  oauthAppTesting?: boolean;
  /** Limit a run to these users (tests and admin re-runs). Default: every connected mailbox. */
  userIds?: string[];
}

export interface DispatchReport {
  paused: boolean;
  mailboxes: number;
  sent: number;
  waiting: Record<string, number>;
  skipped: number;
  unknown: number;
  revoked: number;
  rejected: number;
}

type Candidate = {
  id: string; kind: "initial" | "follow_up_1" | "follow_up_2"; subject: string | null; body: string; contact_id: string; user_company_id: string;
  eligible_at: string | null; followup_confirmed_at: string | null; send_attempts: number; hq_country: string | null; company_id: string;
};

const MAX_REJECTED_ATTEMPTS = 3;

export async function dispatchSends(deps: SendDeps): Promise<DispatchReport> {
  const report: DispatchReport = { paused: false, mailboxes: 0, sent: 0, waiting: {}, skipped: 0, unknown: 0, revoked: 0, rejected: 0 };
  if (await globalSendPaused(deps.db)) return { ...report, paused: true };
  let q = deps.db.from("mailboxes").select("id, user_id, email, status, daily_send_cap").eq("status", "connected");
  if (deps.userIds) q = q.in("user_id", deps.userIds);
  const { data: mailboxes } = await q;
  report.mailboxes = mailboxes?.length ?? 0;
  for (const mb of mailboxes ?? []) {
    try {
      await dispatchMailbox(deps, mb, report);
    } catch (e) {
      deps.log?.(`[send] mailbox ${mb.id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return report;
}

async function dispatchMailbox(deps: SendDeps, mb: { id: string; user_id: string; email: string; status: string; daily_send_cap: number }, report: DispatchReport) {
  const now = deps.now();
  const wait = (reason: string) => (report.waiting[reason] = (report.waiting[reason] ?? 0) + 1);

  const { data: recent } = await deps.db
    .from("outreach_messages")
    .select("sent_at, user_companies!inner(campaigns!inner(user_id))")
    .eq("user_companies.campaigns.user_id", mb.user_id)
    .eq("send_via", "gmail")
    .gte("sent_at", new Date(now.getTime() - 86_400_000).toISOString())
    .order("sent_at", { ascending: false });
  const sentLast24h = recent?.length ?? 0;
  const lastSentAt = recent?.[0]?.sent_at ? new Date(recent[0].sent_at) : null;

  const candidates = await loadCandidates(deps.db, mb.user_id, now);
  if (!candidates.length) return;
  const { data: profile } = await deps.db.from("profiles").select("timezone, cv_json").eq("user_id", mb.user_id).single();

  // Pick the first candidate whose recipient is inside business hours; the rest wait for a later tick.
  let pick: Candidate | null = null;
  for (const c of candidates) {
    const d = canSendNow({ now, globalPause: false, mailboxStatus: mb.status, cap: mb.daily_send_cap, sentLast24h, lastSentAt, messageId: c.id, recipientTz: recipientTimezone(c.hq_country, profile?.timezone) });
    if (d.send) {
      pick = c;
      break;
    }
    wait(d.reason);
    if (d.reason !== "outside_hours") return; // cap and spacing apply to the whole mailbox
  }
  if (!pick) return;

  const check = await sendTimeCheck(deps.db, { userId: mb.user_id, contactId: pick.contact_id, kind: pick.kind, now });
  if (!check.ok) {
    // Suppressed or contacted by someone else: skip this email and its follow-ups. No email: leave for copy-to-send.
    if (check.reason === "no_email") {
      await deps.db.from("outreach_messages").update({ send_via: "manual", send_error: "no contact email" }).eq("id", pick.id);
    } else {
      await deps.db.from("outreach_messages").update({ status: "skipped", send_error: check.reason }).eq("id", pick.id).eq("status", "approved");
      await deps.db.from("outreach_messages").update({ status: "cancelled" }).eq("user_company_id", pick.user_company_id).eq("contact_id", pick.contact_id).neq("kind", "initial").in("status", ["draft", "approved"]);
    }
    report.skipped++;
    return;
  }

  // Claim. If copy-to-send or another tick got there first, nothing happens.
  const { data: claimed } = await deps.db.from("outreach_messages").update({ status: "sending", send_attempts: pick.send_attempts + 1 }).eq("id", pick.id).eq("status", "approved").select("id");
  if (!claimed?.length) return;

  const { data: token } = await deps.db.rpc("mailbox_token_get", { p_mailbox_id: mb.id });
  const thread = pick.kind === "initial" ? null : await previousInThread(deps.db, pick);
  const attachment = pick.kind === "initial" ? await assignmentPdf(deps.db, pick.user_company_id) : null;
  const name = (profile?.cv_json as { name?: string } | null)?.name?.replace(/[<>"]/g, "") ?? "";
  const rfcId = messageIdFor(pick.id, mb.email);
  const body = pick.body.includes(OPT_OUT_LINE) ? pick.body : `${pick.body.trim()}\n\n${OPT_OUT_LINE}`;

  try {
    if (!token) throw new MailboxRevokedError("no stored token");
    const r = await deps.gmail.send(
      token,
      {
        from: name ? `"${name}" <${mb.email}>` : mb.email,
        to: check.email,
        subject: pick.subject ?? "",
        text: body,
        messageId: rfcId,
        inReplyTo: thread?.rfc_message_id ?? null,
        references: thread?.references ?? [],
        threadId: thread?.thread_ref ?? null,
        attachment,
        idempotencyKey: `send:${pick.id}`,
      },
      { userId: mb.user_id, campaignId: null, step: "send" },
    );
    if (!r.sent) {
      // Outside production and not allowlisted: hand back to copy-to-send so nothing is lost.
      await deps.db.from("outreach_messages").update({ status: "approved", send_via: "manual", send_error: "not in EMAIL_ALLOWLIST (non-production)" }).eq("id", pick.id);
      report.skipped++;
      return;
    }
    const at = deps.now().toISOString();
    await deps.db.from("outreach_messages").update({ status: "sent", sent_at: at, send_via: "gmail", gmail_message_id: r.id, thread_ref: r.threadId, rfc_message_id: rfcId, send_error: null }).eq("id", pick.id);
    await deps.db.from("contact_touches").insert({ contact_id: pick.contact_id, user_id: mb.user_id, company_id: pick.company_id, touched_at: at });
    await deps.db.from("events").insert({ user_id: mb.user_id, name: "outreach.sent", props_json: { messageId: pick.id, kind: pick.kind, via: "gmail" } });
    report.sent++;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (e instanceof MailboxRevokedError) {
      // Nothing went out (the token failed before or at the send). Keep the draft, pause the mailbox, tell the user once.
      await deps.db.from("outreach_messages").update({ status: "approved", send_error: "mailbox disconnected" }).eq("id", pick.id);
      await revokeMailbox(deps, mb, msg);
      report.revoked++;
    } else if (e instanceof SendRejectedError) {
      const giveUp = pick.send_attempts + 1 >= MAX_REJECTED_ATTEMPTS && e.status !== 429;
      await deps.db.from("outreach_messages").update({ status: "approved", send_error: msg.slice(0, 500), ...(giveUp ? { send_via: "manual" as const } : {}) }).eq("id", pick.id);
      report.rejected++;
    } else {
      await deps.db.from("outreach_messages").update({ status: "send_unknown", send_error: msg.slice(0, 500) }).eq("id", pick.id);
      await deps.db.from("events").insert({ user_id: mb.user_id, name: "outreach.send_unknown", props_json: { messageId: pick.id } });
      report.unknown++;
    }
  }
}

async function loadCandidates(db: Db, userId: string, now: Date): Promise<Candidate[]> {
  const { data } = await db
    .from("outreach_messages")
    .select("id, kind, subject, body, contact_id, user_company_id, eligible_at, followup_confirmed_at, send_attempts, send_via, created_at, user_companies!inner(company_id, companies!inner(hq_country), campaigns!inner(user_id, state))")
    .eq("user_companies.campaigns.user_id", userId)
    .eq("status", "approved")
    .eq("released_to_user", true)
    .order("created_at", { ascending: true })
    .limit(50);
  return (data ?? [])
    .filter((m) => m.send_via !== "manual")
    .filter((m) => !["paused", "closed"].includes((m.user_companies as unknown as { campaigns: { state: string } }).campaigns.state))
    // Follow-ups go only after the user's "no reply yet" and the wait time (SPEC 13).
    .filter((m) => m.kind === "initial" || (m.followup_confirmed_at && (!m.eligible_at || Date.parse(m.eligible_at) <= now.getTime())))
    .map((m) => {
      const uc = m.user_companies as unknown as { company_id: string; companies: { hq_country: string | null } };
      return { ...m, kind: m.kind as Candidate["kind"], company_id: uc.company_id, hq_country: uc.companies.hq_country };
    });
}

/** The earlier emails to this contact, for threadId, In-Reply-To and References. Only Gmail-sent ones carry ids. */
async function previousInThread(db: Db, c: Candidate): Promise<{ thread_ref: string | null; rfc_message_id: string | null; references: string[] } | null> {
  const { data } = await db
    .from("outreach_messages")
    .select("kind, thread_ref, rfc_message_id, send_via")
    .eq("user_company_id", c.user_company_id)
    .eq("contact_id", c.contact_id)
    .eq("status", "sent")
    .order("sent_at", { ascending: true });
  const sent = (data ?? []).filter((m) => m.send_via === "gmail" && m.rfc_message_id);
  const last = sent.at(-1);
  if (!last) return null;
  return { thread_ref: last.thread_ref, rfc_message_id: last.rfc_message_id, references: sent.slice(0, -1).map((m) => m.rfc_message_id!) };
}

async function assignmentPdf(db: Db, userCompanyId: string): Promise<{ filename: string; contentType: string; data: Uint8Array } | null> {
  const { data: a } = await db.from("assignments").select("file_path, user_companies!inner(companies!inner(name))").eq("user_company_id", userCompanyId).eq("status", "approved").order("version", { ascending: false }).limit(1).maybeSingle();
  if (!a?.file_path) return null;
  const { data: blob, error } = await db.storage.from("generated").download(a.file_path);
  if (error || !blob) throw new Error(`assignment PDF missing: ${error?.message ?? a.file_path}`);
  const company = (a.user_companies as unknown as { companies: { name: string } }).companies.name.replace(/[^\w .-]/g, "").trim();
  return { filename: `${company || "Assignment"} - 30-day plan.pdf`, contentType: "application/pdf", data: new Uint8Array(await blob.arrayBuffer()) };
}

async function revokeMailbox(deps: SendDeps, mb: { id: string; user_id: string }, reason: string) {
  const { data: row } = await deps.db.from("mailboxes").update({ status: "revoked", revoked_at: deps.now().toISOString(), last_error: reason.slice(0, 300) }).eq("id", mb.id).select("reconnect_notified_at").single();
  await deps.db.from("events").insert({ user_id: mb.user_id, name: "gmail.revoked", props_json: {} });
  if (row?.reconnect_notified_at) return;
  const { data: p } = await deps.db.from("profiles").select("email").eq("user_id", mb.user_id).single();
  if (!p?.email) return;
  await deps.resend.send(
    {
      to: p.email,
      subject: `${PRODUCT_NAME}: reconnect Gmail to keep sending`,
      text: reconnectText(deps.appUrl, deps.oauthAppTesting ?? false),
      idempotencyKey: `gmail-revoked:${mb.id}:${deps.now().toISOString().slice(0, 10)}`,
    },
    { userId: mb.user_id, campaignId: null, step: "notify" },
  );
  await deps.db.from("mailboxes").update({ reconnect_notified_at: deps.now().toISOString() }).eq("id", mb.id);
}

/** Reconnect email. Covers the weekly expiry while the Google app is in Testing (Google OAuth overview: 7-day tokens). */
export function reconnectText(appUrl: string, oauthAppTesting: boolean): string {
  const why = oauthAppTesting
    ? "Our Google app is still waiting for Google's verification. Until then, Google ends our access every 7 days, so you need to reconnect once a week. It can also happen if you removed our access or changed your Google password."
    : "This happens if you removed our access in your Google account, changed your Google password, or did not use it for a long time.";
  return `Gmail stopped accepting our access, so we paused sending from your mailbox. Your approved emails are kept.\n\n${why}\n\nReconnect here (it takes a minute): ${appUrl}/app/settings\n\nUntil then you can copy each email and send it yourself.`;
}
