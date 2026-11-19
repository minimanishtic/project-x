"use client";

import { useState } from "react";
import { ErrorText, usePost } from "@/components/client";
import { ASSIGNMENT_LAYOUTS, countWords, sectionWords, type AssignmentLayout, type AssignmentLimits } from "@app/schemas";

export function AssignmentEditor({ id, layout = "one_page", slots, note, headings, limits }: { id: string; layout?: AssignmentLayout; slots: Record<string, string>; note?: string; headings?: Record<string, string>; limits?: AssignmentLimits }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(slots);
  const [heads, setHeads] = useState(headings ?? {});
  const [n, setN] = useState(note ?? "");
  const { post, busy, error } = usePost();
  const sections = ASSIGNMENT_LAYOUTS[layout].sections.filter((s) => s.key in slots); // a brief keeps the sections it was written with (D186)
  const lim = limits ?? { max_words: 450 };
  const words = sectionWords(layout, draft);
  const noteWords = countWords(n);
  const tooLong = words > lim.max_words || (layout === "kb_brief" && !!lim.note_max_words && noteWords > lim.note_max_words);
  if (!open) return <button onClick={() => setOpen(true)} className="rounded border border-neutral-300 px-3 py-1.5 text-sm">Edit assignment</button>;
  return (
    <div className="space-y-3">
      {sections.map((s) => (
        <label key={s.key} className="block text-sm">
          <span className="font-medium">{s.label}</span>
          {heads[s.key] !== undefined && (
            <input value={heads[s.key]} onChange={(e) => setHeads({ ...heads, [s.key]: e.target.value })} aria-label={`${s.label} heading`} placeholder="Heading: state the point" className="mt-1 w-full rounded border border-neutral-300 p-1.5 font-medium" />
          )}
          <textarea value={draft[s.key] ?? ""} onChange={(e) => setDraft({ ...draft, [s.key]: e.target.value })} rows={s.rows} className="mt-1 w-full rounded border border-neutral-300 p-2" />
        </label>
      ))}
      <p className={`text-xs ${words > lim.max_words ? "text-red-700" : lim.min_words && words < lim.min_words ? "text-amber-800" : "text-neutral-500"}`}>
        {lim.min_words ? `${words} words. Aim for ${lim.min_words} to ${lim.max_words}.` : `${words} of ${lim.max_words} words`}
      </p>
      {layout === "kb_brief" && (
        <label className="block text-sm">
          <span className="font-medium">Note sent with the brief</span>
          <textarea value={n} onChange={(e) => setN(e.target.value)} rows={4} className="mt-1 w-full rounded border border-neutral-300 p-2" />
          {lim.note_max_words && <span className={`text-xs ${noteWords > lim.note_max_words ? "text-red-700" : "text-neutral-500"}`}>{noteWords} of {lim.note_max_words} words</span>}
        </label>
      )}
      <ErrorText error={error} />
      <div className="flex gap-2">
        <button disabled={busy || tooLong} onClick={() => void post(`/api/assignments/${id}/edit`, layout === "kb_brief" ? { slots: draft, note: n, headings: heads } : { slots: draft }, () => setOpen(false))} className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-50">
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
      <ErrorText error={error} />
      <button disabled={busy} onClick={() => void post(`/api/outreach/${id}/edit`, { subject: s, body: b }, () => setOpen(false))} className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white">
        Save
      </button>
    </div>
  );
}

/** D211: a LinkedIn message has no subject. `max` shows a live count for the connection note. */
export function LinkedInEditor({ id, body, max }: { id: string; body: string; max?: number }) {
  const [open, setOpen] = useState(false);
  const [b, setB] = useState(body);
  const { post, busy, error } = usePost();
  if (!open) return <button onClick={() => setOpen(true)} className="rounded border border-neutral-300 px-3 py-1.5 text-sm">Edit</button>;
  const n = [...b.trim()].length;
  return (
    <div className="mt-2 space-y-2">
      <textarea value={b} onChange={(e) => setB(e.target.value)} rows={5} className="w-full rounded border border-neutral-300 p-2 text-sm" />
      {max !== undefined && <p className={`text-xs ${n > max ? "text-amber-800" : "text-neutral-600"}`}>{n} of {max} characters</p>}
      <ErrorText error={error} />
      <button disabled={busy} onClick={() => void post(`/api/outreach/${id}/edit`, { subject: "", body: b }, () => setOpen(false))} className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white">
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
