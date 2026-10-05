import { notFound } from "next/navigation";
import { CopyButton } from "@/components/client";
import { Card, PageTitle } from "@/components/ui";
import { adminDb, signedUrl } from "@/lib/admin-db";
import { requireUser } from "@/lib/auth";
import { gmailConnected, outreachFor, ownedCompany, releasedAssignment, waitingGates } from "@/lib/data";
import { EmailsDecision, SendTools } from "../../../gate-actions";
import { EmailEditor } from "../../../editors";

export const dynamic = "force-dynamic";

export default async function OutreachPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/app/company/${id}/outreach`);
  const db = adminDb();
  const uc = await ownedCompany(db, user.id, id);
  if (!uc) notFound();
  const [msgs, gates, assignment, gmail] = await Promise.all([outreachFor(db, user.id, uc), waitingGates(db, uc.campaignId), releasedAssignment(db, id), gmailConnected(db, user.id)]);
  const g5 = gates.find((g) => g.kind === "g5" && g.user_company_id === id);
  const pdf = await signedUrl(assignment?.file_path ?? null);
  const initials = msgs.filter((m) => m.kind === "initial");
  return (
    <main className="space-y-4">
      <PageTitle title={`Emails for ${uc.company.name}`} sub={gmail ? "Approved emails send from your Gmail with the assignment attached. You can also send any of them yourself." : "You send each email from your own mail, with the assignment attached. Then tell us you sent it."} />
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
                {pdf && <a className="rounded border border-neutral-300 px-3 py-1.5 text-sm" href={pdf}>Download assignment PDF</a>}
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
