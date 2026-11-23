import { notFound } from "next/navigation";
import { AutoRefresh, CopyButton } from "@/components/client";
import { ExternalLink } from "lucide-react";
import { ButtonLink, Callout, Card, CardTitle, Empty, MessagePill, PageTitle, Person } from "@/components/blocks";
import { CompanyNav } from "@/components/company-nav";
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
    <main className="space-y-5">
      <PageTitle title={`${linkedin ? "LinkedIn messages" : "Emails"} for ${uc.company.name}`} sub={linkedin ? linkedinSub : emailSub} back={{ href: "/app", label: "Dashboard" }} />
      <CompanyNav id={id} active="messages" />
      {initials.length === 0 && <Empty>No messages ready yet, or our team is reviewing them.</Empty>}
      {approval === "applying" && (
        <Callout tone="running" role="status">
          Saving your approval. This takes a few seconds, and the page updates by itself.
          <AutoRefresh seconds={3} />
        </Callout>
      )}
      {approval === "slow" && (
        <Callout tone="needs" role="status">Your approval is saved, but the next step has not started yet. Reload this page in a minute.</Callout>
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
              <Person name={m.contact.name} detail={m.contact.title}>
                <MessagePill status={m.status} />
              </Person>
              <h3 className="mt-5 text-sm font-semibold">Invitation to connect</h3>
              <NoteChoice id={m.id} included={withNote} locked={!open} />
              {withNote ? (
                <>
                  <p className="copy mt-3 rounded-lg border border-border bg-muted/50 p-4">{m.body}</p>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{noteLength} of {LINKEDIN_NOTE_MAX_CHARS.free} characters. The note says who you are and nothing about the company; the message after they accept carries your brief.</p>
                </>
              ) : (
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">This invitation goes without a note. On LinkedIn, press Connect and choose to send without a note.</p>
              )}
              {m.review?.mixed_quality && (
                <Callout tone="needs" role="status" className="mt-4" title="Edit before you send. Our review found problems it could not fix in two tries:">
                  <ul className="list-disc space-y-1 pl-5">{m.review.unresolved.map((r) => <li key={r}>{r}</li>)}</ul>
                </Callout>
              )}
              {!!m.review?.notes.length && (
                <details className="mt-4 text-sm">
                  <summary className="cursor-pointer font-medium text-muted-foreground hover:text-foreground">Reviewer notes ({m.review.notes.length}): small points you may want to fix</summary>
                  <ul className="mt-2 list-disc space-y-1 pl-5 leading-relaxed text-muted-foreground">{m.review.notes.map((r) => <li key={r}>{r}</li>)}</ul>
                </details>
              )}
              {open && withNote && <div className="mt-3"><LinkedInEditor id={m.id} body={m.body} max={LINKEDIN_NOTE_MAX_CHARS.free} /></div>}
              {["approved", "sent"].includes(m.status) && (
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {m.contact.linkedin_url && <ButtonLink href={m.contact.linkedin_url} variant="outline" size="sm" external><ExternalLink aria-hidden />Open LinkedIn profile</ButtonLink>}
                  {withNote && <CopyButton text={m.body} label="Copy note" />}
                  {link && <ButtonLink href={link} variant="outline" size="sm" external>See the brief page</ButtonLink>}
                  {m.status === "approved" && <SendTools id={m.id} status={m.status} linkedin />}
                </div>
              )}
              {/* Q71 (D238): after the invitation, first "did they accept", then the message with the brief, then a reply. */}
              {m.status === "sent" && <LinkedInNextStep name={m.contact.name} initial={{ id: m.id, reply_type: m.reply_type }} later={followUps} profileUrl={m.contact.linkedin_url} />}
              {followUps.length > 0 && (
                <details className="mt-4 border-t border-border pt-4 text-sm">
                  <summary className="cursor-pointer font-medium text-muted-foreground hover:text-foreground">After they accept: the message with your brief, then one follow-up</summary>
                  {followUps.map((f) => (
                    <div key={f.id} className="mt-3">
                      <p className="text-xs font-medium text-muted-foreground">{f.kind === "follow_up_1" ? "Message once they accept" : "Follow-up, if there is no reply"}</p>
                      <p className="copy mt-1.5 text-muted-foreground">{f.body}</p>
                    </div>
                  ))}
                </details>
              )}
            </Card>
          );
        }
        return (
          <Card key={m.id}>
            <Person name={m.contact.name} detail={<>{m.contact.title}{m.contact.email ? ` <${m.contact.email}>` : ""}</>}>
              <MessagePill status={m.status} />
            </Person>
            <div className="mt-5 rounded-lg border border-border bg-muted/50 p-4">
              <p className="text-sm font-semibold">{m.subject}</p>
              <p className="copy mt-2">{m.body}</p>
            </div>
            {["draft", "approved"].includes(m.status) && <div className="mt-3"><EmailEditor id={m.id} subject={m.subject ?? ""} body={m.body} /></div>}
            {["approved", "sent", "sending", "send_unknown", "bounced"].includes(m.status) && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {m.contact.email && <CopyButton text={m.contact.email} label="Copy address" />}
                <CopyButton text={m.subject ?? ""} label="Copy subject" />
                <CopyButton text={m.body} label="Copy body" />
                {link && <ButtonLink href={link} variant="outline" size="sm" external>See the brief page</ButtonLink>}
                <SendTools id={m.id} status={m.status} gmail={gmail && m.send_via !== "manual"} />
              </div>
            )}
            {followUps.length > 0 && (
              <details className="mt-4 border-t border-border pt-4 text-sm">
                <summary className="cursor-pointer font-medium text-muted-foreground hover:text-foreground">Follow-ups (only after you confirm there was no reply)</summary>
                {followUps.map((f) => <p key={f.id} className="copy mt-3 text-muted-foreground">{f.body}</p>)}
              </details>
            )}
          </Card>
        );
      })}
      {others.length > 0 && (
        <Card>
          <CardTitle sub="We wrote no messages for them. The links are here if you want to reach out yourself.">Other people at {uc.company.name}</CardTitle>
          <ul className="mt-3 divide-y divide-border text-sm">
            {others.map((p) => (
              <li key={p.linkedin_url} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                <span>{p.name}{p.title ? <span className="text-muted-foreground">, {p.title}</span> : ""}</span>
                <a className="link" href={p.linkedin_url} target="_blank" rel="noopener noreferrer">Open profile</a>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {g5 && initials.length > 0 && <Card className="border-needs-border"><EmailsDecision gateId={g5.id} linkedin={linkedin} messages={initials.map((m) => ({ id: m.id, to: `${m.contact.name} (${m.contact.title})` }))} /></Card>}
    </main>
  );
}
