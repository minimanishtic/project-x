"use client";

import { useState } from "react";
import { ErrorText, usePost } from "@/components/client";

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

/** Each row names the company it decides on (V8 finding: "Company 3" could not be matched to a card). */
export function ShortlistDecision({ gateId, items }: { gateId: string; items: { id: string; name: string; fit: number | null; open: boolean }[] }) {
  const ids = items.map((c) => c.id);
  const { post, busy, error } = usePost();
  const [rejected, setRejected] = useState<Record<string, string>>({});
  return (
    <div className="space-y-3">
      <p className="text-sm text-neutral-700">Approve the companies you want. For any you skip, pick a reason: it shapes next month's list.</p>
      <div className="flex gap-2 text-xs">
        <button type="button" onClick={() => setRejected({})} className="rounded border border-neutral-300 px-2 py-1">Approve all</button>
        <button type="button" onClick={() => setRejected(Object.fromEntries(ids.map((id) => [id, "not_interested"])))} className="rounded border border-neutral-300 px-2 py-1">Skip all</button>
      </div>
      <ul className="space-y-2">
        {ids.map((id) => (
          <li key={id} className="flex flex-wrap items-center gap-2 text-sm">
            <a href={`#uc-${id}`} className="font-medium underline">{items[ids.indexOf(id)]!.name}</a>
            <span className="text-xs text-neutral-600">Fit {items[ids.indexOf(id)]!.fit ?? "?"}{items[ids.indexOf(id)]!.open ? " · Open role" : ""}</span>
            <button type="button" onClick={() => setRejected(({ [id]: _, ...rest }) => rest)} className={`rounded px-2 py-1 ${!rejected[id] ? "bg-green-700 text-white" : "border border-neutral-300"}`}>Approve</button>
            {REASONS.map(([v, l]) => (
              <button key={v} type="button" onClick={() => setRejected((r) => ({ ...r, [id]: v }))} className={`rounded px-2 py-1 text-xs ${rejected[id] === v ? "bg-neutral-800 text-white" : "border border-neutral-300"}`}>{l}</button>
            ))}
          </li>
        ))}
      </ul>
      <ErrorText error={error} />
      <button
        disabled={busy}
        onClick={() => void post(`/api/gates/${gateId}/decision`, { kind: "g2", companies: ids.map((id) => (rejected[id] ? { userCompanyId: id, approve: false, reason: rejected[id] } : { userCompanyId: id, approve: true })) })}
        className="rounded bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-50"
      >
        {busy ? "Saving..." : `Approve ${ids.length - Object.keys(rejected).length} and skip ${Object.keys(rejected).length}`}
      </button>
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

export function EmailsDecision({ gateId, messages }: { gateId: string; messages: { id: string; to: string }[] }) {
  const { post, busy, error } = usePost();
  const [skip, setSkip] = useState<string[]>([]);
  return (
    <div className="space-y-3">
      {messages.map((m) => (
        <label key={m.id} className="block text-sm">
          <input type="checkbox" checked={!skip.includes(m.id)} onChange={() => setSkip((s) => (s.includes(m.id) ? s.filter((x) => x !== m.id) : [...s, m.id]))} /> Send to {m.to}
        </label>
      ))}
      <ErrorText error={error} />
      <button
        disabled={busy}
        onClick={() => void post(`/api/gates/${gateId}/decision`, { kind: "g5", messages: messages.map((m) => ({ messageId: m.id, action: skip.includes(m.id) ? "skip" : "approve" })) })}
        className="rounded bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-50"
      >
        Approve {messages.length - skip.length} email(s)
      </button>
    </div>
  );
}

/** Send controls per email (BUILD_PLAN 4.7): Gmail sending when connected, copy-to-send always available. */
export function SendTools({ id, status, gmail = false }: { id: string; status: string; gmail?: boolean }) {
  const { post, busy, error } = usePost();
  if (status === "sent") {
    return (
      <div className="space-y-2">
        <ReplyButtons id={id} />
        <button disabled={busy} onClick={() => void post(`/api/outreach/${id}/bounce`)} className="text-xs text-neutral-600 underline">
          It bounced
        </button>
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

export function ConfirmFollowUp({ id }: { id: string }) {
  const { post, busy, error } = usePost();
  return (
    <div>
      <button disabled={busy} onClick={() => void post(`/api/followups/${id}/confirm`)} className="rounded border border-neutral-300 px-3 py-1.5 text-sm">
        No reply yet: show follow-up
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
