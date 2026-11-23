import { notFound } from "next/navigation";
import { AutoRefresh, CopyButton } from "@/components/client";
import { Card, PageTitle } from "@/components/ui";
import { LINKEDIN_NOTE_MAX_CHARS, briefUrl, noteIncluded } from "@app/core";
import { serverEnv } from "@app/core/env";
import { adminDb } from "@/lib/admin-db";
import { requireUser } from "@/lib/auth";
import { approvalState } from "@/lib/approval-state";
import { gmailConnected, latestGate, otherPeopleFor, outreachFor, ownedCompany, waitingGates } from "@/lib/data";
import { linkedInPlanFor } from "@/lib/linkedin-note";
import { EmailsDecision, SendTools } from "../../../gate-actions";
import { EmailEditor, LinkedInEditor } from "../../../editors";
import { LinkedInPlanChoice, NoteChoice } from "../../../linkedin-note";
import { LinkedInNextStep } from "../../../linkedin-next";

export const dynamic = "force-dynamic";

export default async function OutreachPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/app/company/${id}/outreach`);
  const db = adminDb();
  const uc = await ownedCompany(db, user.id, id);
  if (!uc) notFound();
  const [msgs, gates, gmail, tokenRow, others, plan, lastG5] = await Promise.all([
    outreachFor(db, user.id, uc), waitingGates(db, uc.campaignId), serverEnv().GMAIL_SEND_ENABLED ? gmailConnected(db, user.id) : false, // D167
    db.from("user_companies").select("brief_token").eq("id", id).maybeSingle(),
    otherPeopleFor(db, uc),
    linkedInPlanFor(db, user.id),
    latestGate(db, id, "g5"),
  ]);
  const g5 = gates.find((g) => g.kind === "g5" && g.user_company_id === id);
  // The approval is saved at once and applied by the background run some seconds later; say so in between.
  const approval = approvalState(uc.status, lastG5, new Date());
  // D158: the brief goes as a link inside the first email; this is the same page the recipient sees.
  const link = tokenRow.data?.brief_token ? briefUrl(serverEnv().NEXT_PUBLIC_APP_URL, tokenRow.data.brief_token) : null;
  const initials = msgs.filter((m) => m.kind === "initial");
  // D211: people found on LinkedIn have no email. The user sends a connection note, then a message once accepted.
  const linkedin = initials.length > 0 && initials.every((m) => m.channel === "linkedin");
  const emailSub = gmail ? "Approved emails send from your Gmail. The first email links to your brief. You can also send any of them yourself." : "You send each email from your own mail. The first email already links to your brief. Then tell us you sent it.";
  const linkedinSub = "You send these yourself on LinkedIn. We never connect or message for you. Send the invitation first, with its note or without, then tell us you sent it. The message that follows links to your brief.";
  return (
    <main className="space-y-4">
      <PageTitle title={`${linkedin ? "LinkedIn messages" : "Emails"} for ${uc.company.name}`} sub={linkedin ? linkedinSub : emailSub} />
      {initials.length === 0 && <Card><p className="text-sm text-neutral-700">No messages ready yet, or our team is reviewing them.</p></Card>}
      {approval === "applying" && (
        <Card>
          <p role="status" className="text-sm text-neutral-700">Saving your approval. This takes a few seconds, and the page updates by itself.</p>
          <AutoRefresh seconds={3} />
        </Card>
      )}
      {approval === "slow" && (
        <Card>
          <p role="status" className="text-sm text-neutral-700">Your approval is saved, but the next step has not started yet. Reload this page in a minute.</p>
        </Card>
      )}
      {/* D237: the note on an invitation is the user's choice; a free account has only a few notes a month. */}
      {linkedin && <Card><LinkedInPlanChoice plan={plan} /></Card>}
      {initials.map((m) => {
        const followUps = msgs.filter((f) => f.kind !== "initial" && f.contact_id === m.contact_id);
        if (m.channel === "linkedin") {
          const noteLength = [...m.body.trim()].length;
          const withNote = noteIncluded(m.with_note, plan);
          const open = ["draft", "approved"].includes(m.status);
          return (
            <Card key={m.id}>
              <p className="text-sm text-neutral-600">To {m.contact.name}, {m.contact.title} | {m.status}</p>
              <p className="mt-2 font-medium">Invitation to connect</p>
              <NoteChoice id={m.id} included={withNote} locked={!open} />
              {withNote ? (
                <>
                  <pre className="mt-2 whitespace-pre-wrap text-sm">{m.body}</pre>
                  <p className="mt-1 text-xs text-neutral-600">{noteLength} of {LINKEDIN_NOTE_MAX_CHARS.free} characters. The note says who you are and nothing about the company; the message after they accept carries your brief.</p>
                </>
              ) : (
                <p className="mt-2 text-sm text-neutral-700">This invitation goes without a note. On LinkedIn, press Connect and choose to send without a note.</p>
              )}
              {m.review?.mixed_quality && (
                <div role="status" className="mt-3 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                  <p className="font-medium">Edit before you send. Our review found problems it could not fix in two tries:</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5">{m.review.unresolved.map((r) => <li key={r}>{r}</li>)}</ul>
                </div>
              )}
              {!!m.review?.notes.length && (
                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer text-neutral-700">Reviewer notes ({m.review.notes.length}): small points you may want to fix</summary>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-neutral-700">{m.review.notes.map((r) => <li key={r}>{r}</li>)}</ul>
                </details>
              )}
              {open && withNote && <div className="mt-2"><LinkedInEditor id={m.id} body={m.body} max={LINKEDIN_NOTE_MAX_CHARS.free} /></div>}
              {["approved", "sent"].includes(m.status) && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {m.contact.linkedin_url && <a className="rounded border border-neutral-300 px-3 py-1.5 text-sm" href={m.contact.linkedin_url} target="_blank" rel="noopener noreferrer">Open LinkedIn profile</a>}
                  {withNote && <CopyButton text={m.body} label="Copy note" />}
                  {link && <a className="rounded border border-neutral-300 px-3 py-1.5 text-sm" href={link} target="_blank" rel="noopener noreferrer">See the brief page</a>}
                  {m.status === "approved" && <SendTools id={m.id} status={m.status} linkedin />}
                </div>
              )}
              {/* Q71 (D238): after the invitation, first "did they accept", then the message with the brief, then a reply. */}
              {m.status === "sent" && <LinkedInNextStep name={m.contact.name} initial={{ id: m.id, reply_type: m.reply_type }} later={followUps} profileUrl={m.contact.linkedin_url} />}
              {followUps.length > 0 && (
                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer text-neutral-700">After they accept: the message with your brief, then one follow-up</summary>
                  {followUps.map((f) => (
                    <div key={f.id} className="mt-2">
                      <p className="text-neutral-600">{f.kind === "follow_up_1" ? "Message once they accept" : "Follow-up, if there is no reply"}</p>
                      <pre className="mt-1 whitespace-pre-wrap text-neutral-700">{f.body}</pre>
                    </div>
                  ))}
                </details>
              )}
            </Card>
          );
        }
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
      {others.length > 0 && (
        <Card>
          <p className="font-medium">Other people at {uc.company.name}</p>
          <p className="mt-1 text-sm text-neutral-600">We wrote no messages for them. The links are here if you want to reach out yourself.</p>
          <ul className="mt-2 space-y-1 text-sm">
            {others.map((p) => (
              <li key={p.linkedin_url}>{p.name}{p.title ? `, ${p.title}` : ""} <a className="underline" href={p.linkedin_url} target="_blank" rel="noopener noreferrer">Open profile</a></li>
            ))}
          </ul>
        </Card>
      )}
      {g5 && initials.length > 0 && <Card><EmailsDecision gateId={g5.id} linkedin={linkedin} messages={initials.map((m) => ({ id: m.id, to: `${m.contact.name} (${m.contact.title})` }))} /></Card>}
    </main>
  );
}
