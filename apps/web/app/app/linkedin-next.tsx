import { ExternalLink } from "lucide-react";
import { ButtonLink, Pill } from "@/components/blocks";
import { CopyButton } from "@/components/client";
import { linkedInStep, type LaterMessage } from "@/lib/linkedin-flow";
import { ConfirmFollowUp, ReplyButtons, SaidNo, SendTools } from "./gate-actions";

/**
 * The next step for one person once their LinkedIn invitation is marked sent (Q71, D238). The same on the company's
 * messages page and on Pipeline: did they accept, the message with the brief, a reply, the one follow-up. A reply is
 * asked for only after the message with the brief has gone out, because that message is the only one that carries it.
 */
export function LinkedInNextStep({ name, initial, later, profileUrl }: { name: string; initial: { id: string; reply_type: string | null }; later: LaterMessage[]; profileUrl: string | null }) {
  const s = linkedInStep(initial, later);
  const profile = profileUrl ? (
    <ButtonLink href={profileUrl} variant="outline" size="sm" external>
      <ExternalLink aria-hidden />
      Open LinkedIn profile
    </ButtonLink>
  ) : null;
  return (
    <div role="group" aria-label={`Next step for ${name}`} className="mt-4 space-y-3 border-t border-border pt-4 text-sm">
      {initial.reply_type && <Pill tone={initial.reply_type === "no" ? "idle" : "done"}>Reply: {initial.reply_type.replace("_", " ")}</Pill>}
      {s.step === "ask_accepted" && !s.replied && (
        <>
          <p className="font-semibold">Did they accept your invitation?</p>
          <p className="leading-relaxed text-muted-foreground">When they accept, the message with your brief is ready to send. We ask about a reply after that.</p>
          <div className="flex flex-wrap items-center gap-2">
            <ConfirmFollowUp id={s.briefId} label="They accepted: show the message" />
            <SaidNo id={initial.id} />
          </div>
        </>
      )}
      {s.step === "ask_accepted" && s.replied && (
        <>
          <p className="leading-relaxed text-muted-foreground">They replied before your message with the brief went out. It is still here when you want to send it.</p>
          <ConfirmFollowUp id={s.briefId} label="Show the message" />
        </>
      )}
      {s.step === "send_brief" && (
        <>
          <p className="font-semibold">Message with your brief</p>
          <p className="copy rounded-lg border border-border bg-muted/50 p-4">{s.brief.body}</p>
          <div className="flex flex-wrap items-center gap-2">
            {profile}
            <CopyButton text={s.brief.body} label="Copy message" />
            <SendTools id={s.brief.id} status={s.brief.status} linkedin />
          </div>
        </>
      )}
      {s.step === "await_reply" && (
        <>
          <ReplyButtons id={initial.id} />
          {s.followUp?.status === "draft" && (
            <>
              <p className="text-muted-foreground">Follow-up: {s.followUp.eligible_at ? `due ${s.followUp.eligible_at.slice(0, 10)}` : "due once you send the message before it"}</p>
              <ConfirmFollowUp id={s.followUp.id} />
            </>
          )}
          {s.followUp && s.followUp.status !== "draft" && (
            <>
              <p className="font-semibold">Follow-up</p>
              <p className="copy rounded-lg border border-border bg-muted/50 p-4">{s.followUp.body}</p>
              <div className="flex flex-wrap items-center gap-2">
                {profile}
                <CopyButton text={s.followUp.body} label="Copy message" />
                <SendTools id={s.followUp.id} status={s.followUp.status} linkedin />
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
