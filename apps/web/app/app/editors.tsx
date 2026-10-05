"use client";

import { useState } from "react";
import { ErrorText, usePost } from "@/components/client";

const LABELS: Record<string, string> = {
  title: "Title", problem_statement: "The problem", why_it_matters: "Why it matters", move_1: "Move 1", move_2: "Move 2", move_3: "Move 3",
  matching_win: "Where I have done this before", opening_question: "A question for you",
};

export function AssignmentEditor({ id, slots }: { id: string; slots: Record<string, string> }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(slots);
  const { post, busy, error } = usePost();
  const words = Object.values(draft).join(" ").split(/\s+/).filter(Boolean).length;
  if (!open) return <button onClick={() => setOpen(true)} className="rounded border border-neutral-300 px-3 py-1.5 text-sm">Edit assignment</button>;
  return (
    <div className="space-y-3">
      {Object.keys(LABELS).map((k) => (
        <label key={k} className="block text-sm">
          <span className="font-medium">{LABELS[k]}</span>
          <textarea value={draft[k] ?? ""} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} rows={k === "title" ? 1 : 3} className="mt-1 w-full rounded border border-neutral-300 p-2" />
        </label>
      ))}
      <p className={`text-xs ${words > 450 ? "text-red-700" : "text-neutral-500"}`}>{words} of 450 words</p>
      <ErrorText error={error} />
      <div className="flex gap-2">
        <button disabled={busy || words > 450} onClick={() => void post(`/api/assignments/${id}/edit`, { slots: draft }, () => setOpen(false))} className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-50">
          {busy ? "Saving..." : "Save new version"}
        </button>
        <button onClick={() => setOpen(false)} className="rounded border border-neutral-300 px-3 py-1.5 text-sm">Cancel</button>
      </div>
    </div>
  );
}

export function EmailEditor({ id, subject, body }: { id: string; subject: string; body: string }) {
  const [open, setOpen] = useState(false);
  const [s, setS] = useState(subject);
  const [b, setB] = useState(body);
  const { post, busy, error } = usePost();
  if (!open) return <button onClick={() => setOpen(true)} className="rounded border border-neutral-300 px-3 py-1.5 text-sm">Edit</button>;
  return (
    <div className="mt-2 space-y-2">
      <input value={s} onChange={(e) => setS(e.target.value)} className="w-full rounded border border-neutral-300 p-1.5 text-sm" />
      <textarea value={b} onChange={(e) => setB(e.target.value)} rows={8} className="w-full rounded border border-neutral-300 p-2 text-sm" />
      <p className="text-xs text-neutral-500">The opt-out line stays at the end of every email.</p>
      <ErrorText error={error} />
      <button disabled={busy} onClick={() => void post(`/api/outreach/${id}/edit`, { subject: s, body: b }, () => setOpen(false))} className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white">
        Save
      </button>
    </div>
  );
}

export function Checklist({ items }: { items: string[] }) {
  const [done, setDone] = useState<number[]>([]);
  return (
    <ul className="space-y-1 text-sm">
      {items.map((t, i) => (
        <li key={i}>
          <label><input type="checkbox" checked={done.includes(i)} onChange={() => setDone((d) => (d.includes(i) ? d.filter((x) => x !== i) : [...d, i]))} /> {t}</label>
        </li>
      ))}
    </ul>
  );
}
