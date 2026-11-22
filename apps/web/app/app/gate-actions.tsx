"use client";

import { useState, type ReactNode } from "react";
import { ErrorText, usePost } from "@/components/client";
import { Card } from "@/components/ui";

export function ConfirmProfile({ gateId }: { gateId: string }) {
  const { post, busy, error } = usePost();
  return (
    <div className="space-y-2">
      <button disabled={busy} onClick={() => void post(`/api/gates/${gateId}/decision`, { kind: "g1", approved: true })} className="rounded bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-50">
        {busy ? "Confirming..." : "Confirm profile and start"}
      </button>
      <ErrorText error={error} />
    </div>
  );
}

const REASONS = [
  ["wrong_stage", "Wrong stage"], ["wrong_industry", "Wrong industry"], ["wrong_location", "Wrong location"], ["too_big", "Too big"], ["too_small", "Too small"],
  ["not_interested", "Not interested"], ["already_applied", "Already applied"], ["other", "Other"],
] as const;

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
        <span className="text-neutral-700">Approve the companies you want. For any you skip, pick a reason: it shapes next month&apos;s list.</span>
        <button type="button" onClick={() => setRejected({})} className="rounded border border-neutral-300 px-2 py-1 text-xs">Approve all</button>
        <button type="button" onClick={() => setRejected(Object.fromEntries(ids.map((id) => [id, "not_interested"])))} className="rounded border border-neutral-300 px-2 py-1 text-xs">Skip all</button>
      </div>
      {items.map((c) => (
        <Card key={c.id} className={rejected[c.id] ? "opacity-60" : ""}>
          {c.body}
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-neutral-100 pt-3 text-sm" aria-label={`Decision for ${c.name}`}>
            <button type="button" onClick={() => setRejected(({ [c.id]: _, ...rest }) => rest)} className={`rounded px-3 py-1 ${!rejected[c.id] ? "bg-green-700 text-white" : "border border-neutral-300"}`}>Approve</button>
            <span className="text-xs text-neutral-500">or skip:</span>
            {REASONS.map(([v, l]) => (
              <button key={v} type="button" onClick={() => setRejected((r) => ({ ...r, [c.id]: v }))} className={`rounded px-2 py-1 text-xs ${rejected[c.id] === v ? "bg-neutral-800 text-white" : "border border-neutral-300"}`}>{l}</button>
            ))}
          </div>
        </Card>
      ))}
      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 rounded-lg border border-neutral-200 bg-white p-3 shadow">
        <button
          disabled={busy}
          onClick={() => void post(`/api/gates/${gateId}/decision`, { kind: "g2", companies: ids.map((id) => (rejected[id] ? { userCompanyId: id, approve: false, reason: rejected[id] } : { userCompanyId: id, approve: true })) })}
          className="rounded bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-50"
        >
          {busy ? "Saving..." : `Approve ${ids.length - skipped} and skip ${skipped}`}
        </button>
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
    <div className="space-y-3">
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Which problem should your assignment tackle?</legend>
        {problems.map((p) => (
          <label key={p.id} className="block text-sm">
            <input type="radio" name="problem" checked={pick === p.id} onChange={() => setPick(p.id)} /> {p.statement}
            {p.id === selected && <span className="ml-2 text-xs text-neutral-500">(current assignment)</span>}
          </label>
        ))}
      </fieldset>
      <ErrorText error={error} />
      <button
        disabled={busy}
        onClick={() => void post(`/api/gates/${gateId}/decision`, { kind: "g3", problemStatementId: pick, assignmentVersion: version, approve: same })}
        className="rounded bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-50"
      >
        {same ? "Approve this assignment" : "Rewrite for this problem"}
      </button>
    </div>
  );
}

export function RolesDecision({ gateId, roles }: { gateId: string; roles: { id: string; title: string }[] }) {
  const { post, busy, error } = usePost();
  const [chosen, setChosen] = useState<string[]>(roles.map((r) => r.id));
  return (
    <div className="space-y-3">
      {roles.map((r) => (
        <label key={r.id} className="block text-sm">
          <input type="checkbox" checked={chosen.includes(r.id)} onChange={() => setChosen((c) => (c.includes(r.id) ? c.filter((x) => x !== r.id) : [...c, r.id]))} /> {r.title}
        </label>
      ))}
      <p className="text-xs text-neutral-600">You apply on the company's site yourself. We never submit applications for you.</p>
      <ErrorText error={error} />
      <button disabled={busy} onClick={() => void post(`/api/gates/${gateId}/decision`, { kind: "g4", roleIds: chosen, cvApproved: true })} className="rounded bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-50">
        Approve CVs and continue
      </button>
    </div>
  );
}

/** Gate 5. `linkedin` (D211): the messages are invitations to connect that the user sends by hand on LinkedIn, each with its note or without (D237). */
export function EmailsDecision({ gateId, messages, linkedin = false }: { gateId: string; messages: { id: string; to: string }[]; linkedin?: boolean }) {
  const { post, busy, error } = usePost();
  const [skip, setSkip] = useState<string[]>([]);
  return (
    <div className="space-y-3">
      {messages.map((m) => (
        <label key={m.id} className="block text-sm">
          <input type="checkbox" checked={!skip.includes(m.id)} onChange={() => setSkip((s) => (s.includes(m.id) ? s.filter((x) => x !== m.id) : [...s, m.id]))} /> {linkedin ? "Write to" : "Send to"} {m.to}
        </label>
      ))}
      <ErrorText error={error} />
      <button
        disabled={busy}
        onClick={() => void post(`/api/gates/${gateId}/decision`, { kind: "g5", messages: messages.map((m) => ({ messageId: m.id, action: skip.includes(m.id) ? "skip" : "approve" })) })}
        className="rounded bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-50"
      >
        Approve {messages.length - skip.length} {linkedin ? "invitation(s)" : "email(s)"}
      </button>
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
          <button disabled={busy} onClick={() => void post(`/api/outreach/${id}/bounce`)} className="text-xs text-neutral-600 underline">
            It bounced
          </button>
        )}
        <ErrorText error={error} />
      </div>
    );
  }
  if (status === "bounced") return <p className="text-sm text-neutral-700">Bounced. We will not email this address again.</p>;
  if (status === "sending") return <p role="status" className="text-sm text-neutral-700">Sending from your Gmail now.</p>;
  return (
    <div className="space-y-1">
      {status === "send_unknown" ? (
        <p className="text-sm text-amber-800">We are not sure this email went out. Check the Sent folder in Gmail. If it is there, confirm below. If not, send it yourself. We will not send it again on our own.</p>
      ) : gmail ? (
        <p className="text-sm text-neutral-700">Queued: sends from your Gmail on a weekday between 9:00 and 17:00 in the recipient&apos;s time zone. You can also send it yourself now.</p>
      ) : null}
      <button disabled={busy} onClick={() => void post(`/api/outreach/${id}/mark-sent`)} className="rounded bg-green-700 px-3 py-1.5 text-sm text-white disabled:opacity-50">
        {status === "send_unknown" ? "It was sent" : "I sent it"}
      </button>
      <ErrorText error={error} />
    </div>
  );
}

export function ReplyButtons({ id }: { id: string }) {
  const { post, error } = usePost();
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span>Got a reply?</span>
      {(["interested", "not_now", "referral", "no"] as const).map((t) => (
        <button key={t} onClick={() => void post(`/api/replies/${id}`, { type: t })} className="rounded border border-neutral-300 px-2 py-1 text-xs">
          {t.replace("_", " ")}
        </button>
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
      <button type="button" disabled={busy} onClick={() => void post(`/api/replies/${id}`, { type: "no" })} className="text-xs text-neutral-600 underline disabled:opacity-50">
        They said no
      </button>
      <ErrorText error={error} />
    </div>
  );
}

export function ConfirmFollowUp({ id, label = "No reply yet: show follow-up" }: { id: string; label?: string }) {
  const { post, busy, error } = usePost();
  return (
    <div>
      <button disabled={busy} onClick={() => void post(`/api/followups/${id}/confirm`)} className="rounded border border-neutral-300 px-3 py-1.5 text-sm">
        {label}
      </button>
      <ErrorText error={error} />
    </div>
  );
}

export function ApplicationStatus({ userCompanyId, roleId, current }: { userCompanyId: string; roleId: string; current: string | null }) {
  const { post, error } = usePost();
  return (
    <label className="text-sm">
      Application:{" "}
      <select
        defaultValue={current ?? ""}
        onChange={(e) => e.target.value && void post("/api/applications", { userCompanyId, roleId, status: e.target.value })}
        className="rounded border border-neutral-300 px-1 py-0.5"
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
