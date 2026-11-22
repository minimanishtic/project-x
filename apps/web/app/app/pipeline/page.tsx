import { serverEnv } from "@app/core/env";
import { loadBundledEngine } from "@app/engines";
import { LAUNCH_FUNCTION } from "@app/schemas";
import { CopyButton } from "@/components/client";
import { Card, PageTitle } from "@/components/ui";
import { adminDb } from "@/lib/admin-db";
import { requireUser } from "@/lib/auth";
import { currentCampaign, gmailConnected } from "@/lib/data";
import { ConfirmFollowUp, SendTools } from "../gate-actions";
import { LinkedInNextStep } from "../linkedin-next";
import { must } from "@app/integrations/db";

export const dynamic = "force-dynamic";

export default async function Pipeline() {
  const user = await requireUser("/app/pipeline");
  const db = adminDb();
  const campaign = await currentCampaign(db, user.id);
  if (!campaign) return <p>No active search.</p>;
  const gmail = serverEnv().GMAIL_SEND_ENABLED && (await gmailConnected(db, user.id)); // D167
  const t = loadBundledEngine(LAUNCH_FUNCTION).config.outreach_timing;
  const gap2 = t.follow_up_2_business_days - t.follow_up_1_business_days;
  const data = must(await db
    .from("outreach_messages")
    .select("id, kind, channel, status, subject, body, sent_at, reply_type, eligible_at, contact_id, user_company_id, send_via, contacts!inner(name, title, email, linkedin_url), user_companies!inner(campaign_id, companies!inner(name))")
    .eq("user_companies.campaign_id", campaign.id)
    .eq("released_to_user", true)
    .order("sent_at", { ascending: false, nullsFirst: false }), "outreach_messages read");
  const msgs = data ?? [];
  const sent = msgs.filter((m) => m.kind === "initial" && m.status === "sent");
  // The first line speaks of what this search uses: emails, LinkedIn (D211), or both.
  const onlyLinkedIn = msgs.length > 0 && msgs.every((m) => m.channel === "linkedin");
  const onlyEmail = msgs.length > 0 && msgs.every((m) => m.channel !== "linkedin");
  const emailSub = `Tell us when someone replies. Follow-up 1 is due ${t.follow_up_1_business_days} business days after you tick "I sent it" on the first email; follow-up 2 is due ${gap2} business days after you send follow-up 1. Each goes out only after you confirm there was no reply.`;
  // Q71 (D238): on LinkedIn the order is the invitation, their acceptance, the message with the brief, a reply, one follow-up.
  const linkedinSub = `On LinkedIn: after you send an invitation, tell us when they accept and the message with your brief is ready to send. After that, tell us when they reply. One follow-up is due ${gap2} business days after that message, only once you confirm there was no reply.`;
  return (
    <main className="space-y-4">
      <PageTitle title="Pipeline" sub={[!onlyLinkedIn && emailSub, !onlyEmail && linkedinSub].filter(Boolean).join(" ")} />
      {sent.length === 0 && <Card><p className="text-sm text-neutral-700">Nothing sent yet.</p></Card>}
      {sent.map((m) => {
        const c = m.contacts as unknown as { name: string; title: string; email: string | null; linkedin_url: string | null };
        // D211: on LinkedIn the first message is a connection note, follow-up 1 is the message for when they accept.
        const linkedin = m.channel === "linkedin";
        const co = (m.user_companies as unknown as { companies: { name: string } }).companies.name;
        const next = msgs.filter((f) => f.contact_id === m.contact_id && f.kind !== "initial" && f.status !== "cancelled").sort((a, b) => a.kind.localeCompare(b.kind));
        const pending = next.find((f) => f.status !== "sent");
        return (
          <Card key={m.id}>
            <p className="text-sm"><span className="font-medium">{c.name}</span>, {c.title} at {co} | sent {m.sent_at?.slice(0, 10)}</p>
            {/* Q71 (D238): LinkedIn has its own order of steps, shared with the company's messages page. */}
            {linkedin && <LinkedInNextStep name={c.name} initial={{ id: m.id, reply_type: m.reply_type }} later={msgs.filter((f) => f.contact_id === m.contact_id && f.kind !== "initial")} profileUrl={c.linkedin_url} />}
            {!linkedin && (m.reply_type ? <p className="mt-1 text-sm text-green-800">Reply: {m.reply_type.replace("_", " ")}</p> : <div className="mt-2"><SendTools id={m.id} status="sent" /></div>)}
            {!linkedin && !m.reply_type && pending && pending.status === "draft" && (
              <div className="mt-2 text-sm">
                <p className="text-neutral-600">{pending.kind.replace(/_/g, " ")}: {pending.eligible_at ? `due ${pending.eligible_at.slice(0, 10)}` : "due once you send the message before it"}</p>
                <ConfirmFollowUp id={pending.id} />
              </div>
            )}
            {!linkedin && !m.reply_type && pending && ["approved", "sending", "send_unknown"].includes(pending.status) && (
              <div className="mt-2 space-y-2 text-sm">
                <pre className="whitespace-pre-wrap">{pending.body}</pre>
                <div className="flex flex-wrap gap-2">
                  {c.email && <CopyButton text={c.email} label="Copy address" />}
                  <CopyButton text={pending.subject ?? ""} label="Copy subject" />
                  <CopyButton text={pending.body} label="Copy body" />
                  <SendTools id={pending.id} status={pending.status} gmail={gmail && pending.send_via !== "manual"} />
                </div>
              </div>
            )}
          </Card>
        );
      })}
    </main>
  );
}
