import { serverEnv } from "@app/core/env";
import { loadBundledEngine } from "@app/engines";
import { LAUNCH_FUNCTION } from "@app/schemas";
import { CopyButton } from "@/components/client";
import { Card, PageTitle } from "@/components/ui";
import { adminDb } from "@/lib/admin-db";
import { requireUser } from "@/lib/auth";
import { currentCampaign, gmailConnected } from "@/lib/data";
import { ConfirmFollowUp, SendTools } from "../gate-actions";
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
  return (
    <main className="space-y-4">
      <PageTitle title="Pipeline" sub={`Tell us when someone replies. Follow-up 1 is due ${t.follow_up_1_business_days} business days after you tick "I sent it" on the first email; follow-up 2 is due ${gap2} business days after you send follow-up 1. Each goes out only after you confirm there was no reply. On LinkedIn, the message is ready as soon as you send the connection note: send it when they accept.`} />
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
            {m.reply_type ? <p className="mt-1 text-sm text-green-800">Reply: {m.reply_type.replace("_", " ")}</p> : <div className="mt-2"><SendTools id={m.id} status="sent" linkedin={linkedin} /></div>}
            {!m.reply_type && pending && pending.status === "draft" && (
              <div className="mt-2 text-sm">
                {linkedin && pending.kind === "follow_up_1" ? (
                  <>
                    <p className="text-neutral-600">Message for when they accept your invitation. It links to your brief.</p>
                    <ConfirmFollowUp id={pending.id} label="They accepted: show the message" />
                  </>
                ) : (
                  <>
                    <p className="text-neutral-600">{pending.kind.replace(/_/g, " ")}: {pending.eligible_at ? `due ${pending.eligible_at.slice(0, 10)}` : "due once you send the message before it"}</p>
                    <ConfirmFollowUp id={pending.id} />
                  </>
                )}
              </div>
            )}
            {!m.reply_type && pending && ["approved", "sending", "send_unknown"].includes(pending.status) && (
              <div className="mt-2 space-y-2 text-sm">
                <pre className="whitespace-pre-wrap">{pending.body}</pre>
                <div className="flex flex-wrap gap-2">
                  {linkedin ? (
                    <>
                      {c.linkedin_url && <a className="rounded border border-neutral-300 px-3 py-1.5 text-sm" href={c.linkedin_url} target="_blank" rel="noopener noreferrer">Open LinkedIn profile</a>}
                      <CopyButton text={pending.body} label="Copy message" />
                    </>
                  ) : (
                    <>
                      {c.email && <CopyButton text={c.email} label="Copy address" />}
                      <CopyButton text={pending.subject ?? ""} label="Copy subject" />
                      <CopyButton text={pending.body} label="Copy body" />
                    </>
                  )}
                  <SendTools id={pending.id} status={pending.status} gmail={!linkedin && gmail && pending.send_via !== "manual"} linkedin={linkedin} />
                </div>
              </div>
            )}
          </Card>
        );
      })}
    </main>
  );
}
