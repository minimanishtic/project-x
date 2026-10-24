import { notFound } from "next/navigation";
import { CopyButton } from "@/components/client";
import { Card, PageTitle } from "@/components/ui";
import { briefUrl } from "@app/core";
import { serverEnv } from "@app/core/env";
import { adminDb } from "@/lib/admin-db";
import { requireUser } from "@/lib/auth";
import { gmailConnected, outreachFor, ownedCompany, waitingGates } from "@/lib/data";
import { EmailsDecision, SendTools } from "../../../gate-actions";
import { EmailEditor } from "../../../editors";

export const dynamic = "force-dynamic";

export default async function OutreachPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/app/company/${id}/outreach`);
  const db = adminDb();
  const uc = await ownedCompany(db, user.id, id);
  if (!uc) notFound();
  const [msgs, gates, gmail, tokenRow] = await Promise.all([
    outreachFor(db, user.id, uc), waitingGates(db, uc.campaignId), serverEnv().GMAIL_SEND_ENABLED ? gmailConnected(db, user.id) : false, // D167
    db.from("user_companies").select("brief_token").eq("id", id).maybeSingle(),
  ]);
  const g5 = gates.find((g) => g.kind === "g5" && g.user_company_id === id);
  // D158: the brief goes as a link inside the first email; this is the same page the recipient sees.
  const link = tokenRow.data?.brief_token ? briefUrl(serverEnv().NEXT_PUBLIC_APP_URL, tokenRow.data.brief_token) : null;
  const initials = msgs.filter((m) => m.kind === "initial");
  return (
    <main className="space-y-4">
      <PageTitle title={`Emails for ${uc.company.name}`} sub={gmail ? "Approved emails send from your Gmail. The first email links to your brief. You can also send any of them yourself." : "You send each email from your own mail. The first email already links to your brief. Then tell us you sent it."} />
      {initials.length === 0 && <Card><p className="text-sm text-neutral-700">No emails ready yet, or our team is reviewing them.</p></Card>}
      {initials.map((m) => {
        const followUps = msgs.filter((f) => f.kind !== "initial" && f.contact_id === m.contact_id);
        return (
          <Card key={m.id}>
            <p className="text-sm text-neutral-600">To {m.contact.name}, {m.contact.title}{m.contact.email ? ` <${m.contact.email}>` : ""} | {m.status}</p>
            <p className="mt-2 font-medium">{m.subject}</p>
            <pre className="mt-1 whitespace-pre-wrap text-sm">{m.body}</pre>
            {["draft", "approved"].includes(m.status) && <div className="mt-2"><EmailEditor id={m.id} subject={m.subject ?? ""} body={m.body} /></div>}
            {["approved", "sent", "sending", "send_unknown", "bounced"].includes(m.status) && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {m.contact.email && <CopyButton text={m.contact.email} label="Copy address" />}
                <CopyButton text={m.subject ?? ""} label="Copy subject" />
                <CopyButton text={m.body} label="Copy body" />
                {link && <a className="rounded border border-neutral-300 px-3 py-1.5 text-sm" href={link} target="_blank" rel="noopener noreferrer">See the brief page</a>}
                <SendTools id={m.id} status={m.status} gmail={gmail && m.send_via !== "manual"} />
              </div>
            )}
            {followUps.length > 0 && (
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer text-neutral-700">Follow-ups (only after you confirm there was no reply)</summary>
                {followUps.map((f) => <pre key={f.id} className="mt-2 whitespace-pre-wrap text-neutral-700">{f.body}</pre>)}
              </details>
            )}
          </Card>
        );
      })}
      {g5 && initials.length > 0 && <Card><EmailsDecision gateId={g5.id} messages={initials.map((m) => ({ id: m.id, to: `${m.contact.name} (${m.contact.title})` }))} /></Card>}
    </main>
  );
}
