"use client";

import { useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import { Card } from "@/components/blocks";
import { ErrorText, usePost } from "@/components/client";
import { CHOICE, FIELD_LABEL, HINT, SELECT } from "@/components/form-styles";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ConfirmProfile({ gateId }: { gateId: string }) {
  const { post, busy, error } = usePost();
  return (
    <div className="space-y-2">
      <Button size="lg" disabled={busy} onClick={() => void post(`/api/gates/${gateId}/decision`, { kind: "g1", approved: true })}>
        {busy ? "Confirming..." : "Confirm profile and start"}
      </Button>
      <ErrorText error={error} />
    </div>
  );
}

const REASONS = [
  ["wrong_stage", "Wrong stage"], ["wrong_industry", "Wrong industry"], ["wrong_location", "Wrong location"], ["too_big", "Too big"], ["too_small", "Too small"],
  ["not_interested", "Not interested"], ["already_applied", "Already applied"], ["other", "Other"],
] as const;

/** A small press-to-choose button: filled when it is the current choice. */
function Choice({ on, tone = "plain", onClick, children }: { on: boolean; tone?: "plain" | "approve"; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        !on && "border-input bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
        on && tone === "approve" && "border-done-border bg-done text-done-foreground",
        on && tone === "plain" && "border-foreground bg-foreground text-background",
      )}
    >
      {children}
    </button>
  );
}

/**
 * Each company's decision sits in its own card, under the evidence it is judged on (Manish, V8 2026-10-30: one list of
 * buttons at the end, away from the cards, was hard to use). The submit bar stays at the bottom of the screen.
 */
export function ShortlistDecision({ gateId, items }: { gateId: string; items: { id: string; name: string; body: ReactNode }[] }) {
  const ids = items.map((c) => c.id);
  const { post, busy, error } = usePost();
  const [rejected, setRejected] = useState<Record<string, string>>({});
  const skipped = Object.keys(rejected).length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">Approve the companies you want. For any you skip, pick a reason: it shapes next month&apos;s list.</span>
        <Button type="button" variant="outline" size="xs" onClick={() => setRejected({})}>Approve all</Button>
        <Button type="button" variant="outline" size="xs" onClick={() => setRejected(Object.fromEntries(ids.map((id) => [id, "not_interested"])))}>Skip all</Button>
      </div>
      {items.map((c) => (
        <Card key={c.id} className={cn("transition-opacity", rejected[c.id] && "opacity-60")}>
          {c.body}
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4 text-sm" aria-label={`Decision for ${c.name}`}>
            <Choice on={!rejected[c.id]} tone="approve" onClick={() => setRejected(({ [c.id]: _, ...rest }) => rest)}>
              {!rejected[c.id] && <Check className="size-3.5" aria-hidden />}
              Approve
            </Choice>
            <span className="px-1 text-xs text-muted-foreground">or skip:</span>
            {REASONS.map(([v, l]) => (
              <Choice key={v} on={rejected[c.id] === v} onClick={() => setRejected((r) => ({ ...r, [c.id]: v }))}>{l}</Choice>
            ))}
          </div>
        </Card>
      ))}
      <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur">
        <Button
          size="lg"
          disabled={busy}
          onClick={() => void post(`/api/gates/${gateId}/decision`, { kind: "g2", companies: ids.map((id) => (rejected[id] ? { userCompanyId: id, approve: false, reason: rejected[id] } : { userCompanyId: id, approve: true })) })}
        >
          {busy ? "Saving..." : `Approve ${ids.length - skipped} and skip ${skipped}`}
        </Button>
        <span className="text-sm text-muted-foreground">{ids.length} on this list</span>
        <ErrorText error={error} />
      </div>
    </div>
  );
}

export function ProblemDecision({ gateId, problems, selected, version }: { gateId: string; problems: { id: string; statement: string }[]; selected: string | null; version: number }) {
  const { post, busy, error } = usePost();
  const [pick, setPick] = useState(selected ?? problems[0]?.id ?? "");
  const same = pick === selected;
  return (
    <div className="space-y-4">
      <fieldset>
        <legend className="text-base font-semibold tracking-tight">Which problem should your assignment tackle?</legend>
        <div className="mt-3 space-y-2">
          {problems.map((p) => (
            <label key={p.id} className={cn(CHOICE, "rounded-lg border border-border px-3.5 py-3 transition-colors has-[:checked]:border-primary/50 has-[:checked]:bg-accent")}>
              <input type="radio" name="problem" checked={pick === p.id} onChange={() => setPick(p.id)} />
              <span>
                {p.statement}
                {p.id === selected && <span className="ml-2 text-xs text-muted-foreground">(current assignment)</span>}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <ErrorText error={error} />
      <Button
        size="lg"
        variant={same ? "default" : "outline"}
        disabled={busy}
        onClick={() => void post(`/api/gates/${gateId}/decision`, { kind: "g3", problemStatementId: pick, assignmentVersion: version, approve: same })}
      >
        {same ? "Approve this assignment" : "Rewrite for this problem"}
      </Button>
    </div>
  );
}

export function RolesDecision({ gateId, roles }: { gateId: string; roles: { id: string; title: string }[] }) {
  const { post, busy, error } = usePost();
  const [chosen, setChosen] = useState<string[]>(roles.map((r) => r.id));
  return (
    <div className="space-y-4">
      <p className="text-base font-semibold tracking-tight">Which roles will you apply for?</p>
      <div className="space-y-2">
        {roles.map((r) => (
          <label key={r.id} className={CHOICE}>
            <input type="checkbox" checked={chosen.includes(r.id)} onChange={() => setChosen((c) => (c.includes(r.id) ? c.filter((x) => x !== r.id) : [...c, r.id]))} /> <span>{r.title}</span>
          </label>
        ))}
      </div>
      <p className={HINT}>You apply on the company&apos;s site yourself. We never submit applications for you.</p>
      <ErrorText error={error} />
      <Button size="lg" disabled={busy} onClick={() => void post(`/api/gates/${gateId}/decision`, { kind: "g4", roleIds: chosen, cvApproved: true })}>
        Approve CVs and continue
      </Button>
    </div>
  );
}

/** Gate 5. `linkedin` (D211): the messages are invitations to connect that the user sends by hand on LinkedIn, each with its note or without (D237). */
export function EmailsDecision({ gateId, messages, linkedin = false }: { gateId: string; messages: { id: string; to: string }[]; linkedin?: boolean }) {
  const { post, busy, error } = usePost();
  const [skip, setSkip] = useState<string[]>([]);
  return (
    <div className="space-y-4">
      <p className="text-base font-semibold tracking-tight">{linkedin ? "Who will you write to?" : "Which emails do you approve?"}</p>
      <div className="space-y-2">
        {messages.map((m) => (
          <label key={m.id} className={CHOICE}>
            <input type="checkbox" checked={!skip.includes(m.id)} onChange={() => setSkip((s) => (s.includes(m.id) ? s.filter((x) => x !== m.id) : [...s, m.id]))} /> <span>{linkedin ? "Write to" : "Send to"} {m.to}</span>
          </label>
        ))}
      </div>
      <ErrorText error={error} />
      <Button
        size="lg"
        disabled={busy}
        onClick={() => void post(`/api/gates/${gateId}/decision`, { kind: "g5", messages: messages.map((m) => ({ messageId: m.id, action: skip.includes(m.id) ? "skip" : "approve" })) })}
      >
        Approve {messages.length - skip.length} {linkedin ? "invitation(s)" : "email(s)"}
      </Button>
    </div>
  );
}

/**
 * Send controls per message (BUILD_PLAN 4.7): Gmail sending when connected, copy-to-send always available.
 * `linkedin` (D211): always sent by hand, and nothing can bounce.
 */
export function SendTools({ id, status, gmail = false, linkedin = false }: { id: string; status: string; gmail?: boolean; linkedin?: boolean }) {
  const { post, busy, error } = usePost();
  if (status === "sent") {
    return (
      <div className="space-y-2">
        <ReplyButtons id={id} />
        {!linkedin && (
          <button disabled={busy} onClick={() => void post(`/api/outreach/${id}/bounce`)} className="text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground">
            It bounced
          </button>
        )}
        <ErrorText error={error} />
      </div>
    );
  }
  if (status === "bounced") return <p className="text-sm text-muted-foreground">Bounced. We will not email this address again.</p>;
  if (status === "sending") return <p role="status" className="text-sm text-running-foreground">Sending from your Gmail now.</p>;
  return (
    <div className="space-y-2">
      {status === "send_unknown" ? (
        <p className="rounded-lg border border-needs-border bg-needs px-3 py-2 text-sm text-needs-foreground">We are not sure this email went out. Check the Sent folder in Gmail. If it is there, confirm below. If not, send it yourself. We will not send it again on our own.</p>
      ) : gmail ? (
        <p className="text-sm text-muted-foreground">Queued: sends from your Gmail on a weekday between 9:00 and 17:00 in the recipient&apos;s time zone. You can also send it yourself now.</p>
      ) : null}
      <Button size="sm" disabled={busy} onClick={() => void post(`/api/outreach/${id}/mark-sent`)}>
        <Check aria-hidden />
        {status === "send_unknown" ? "It was sent" : "I sent it"}
      </Button>
      <ErrorText error={error} />
    </div>
  );
}

const REPLIES = [["interested", "Interested"], ["not_now", "Not now"], ["referral", "Referral"], ["no", "No"]] as const;

export function ReplyButtons({ id }: { id: string }) {
  const { post, error } = usePost();
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className={FIELD_LABEL}>Got a reply?</span>
      {REPLIES.map(([t, label]) => (
        <Button key={t} variant="outline" size="xs" onClick={() => void post(`/api/replies/${id}`, { type: t })}>
          {label}
        </Button>
      ))}
      <ErrorText error={error} />
    </div>
  );
}

/**
 * LinkedIn (Q71, D238): they answered the invitation with a no. Recorded as the "no" reply, so nothing more is offered
 * for this person and they go on the do-not-contact list.
 */
export function SaidNo({ id }: { id: string }) {
  const { post, busy, error } = usePost();
  return (
    <div>
      <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void post(`/api/replies/${id}`, { type: "no" })} className="text-muted-foreground">
        They said no
      </Button>
      <ErrorText error={error} />
    </div>
  );
}

export function ConfirmFollowUp({ id, label = "No reply yet: show follow-up" }: { id: string; label?: string }) {
  const { post, busy, error } = usePost();
  return (
    <div>
      <Button variant="outline" size="sm" disabled={busy} onClick={() => void post(`/api/followups/${id}/confirm`)}>
        {label}
      </Button>
      <ErrorText error={error} />
    </div>
  );
}

export function ApplicationStatus({ userCompanyId, roleId, current }: { userCompanyId: string; roleId: string; current: string | null }) {
  const { post, error } = usePost();
  return (
    <label className="inline-flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted-foreground">Application:</span>
      <select
        defaultValue={current ?? ""}
        onChange={(e) => e.target.value && void post("/api/applications", { userCompanyId, roleId, status: e.target.value })}
        className={cn(SELECT, "h-8")}
      >
        <option value="">Not applied</option>
        <option value="applied">Applied</option>
        <option value="interviewing">Interviewing</option>
        <option value="offer">Offer</option>
        <option value="not_pursuing">Not pursuing</option>
        <option value="rejected">Rejected</option>
      </select>
      <ErrorText error={error} />
    </label>
  );
}
