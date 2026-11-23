"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { ErrorText, usePost } from "@/components/client";
import { CHOICE, FIELD_LABEL } from "@/components/form-styles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
  if (!open) return <Button variant="outline" size="sm" onClick={() => setOpen(true)}><Pencil aria-hidden />Edit assignment</Button>;
  return (
    <div className="space-y-4 rounded-xl border border-border bg-muted/40 p-4 sm:p-5">
      {sections.map((s) => (
        <label key={s.key} className="flex flex-col gap-1.5">
          <span className={FIELD_LABEL}>{s.label}</span>
          {heads[s.key] !== undefined && (
            <Input value={heads[s.key]} onChange={(e) => setHeads({ ...heads, [s.key]: e.target.value })} aria-label={`${s.label} heading`} placeholder="Heading: state the point" className="font-medium" />
          )}
          <Textarea value={draft[s.key] ?? ""} onChange={(e) => setDraft({ ...draft, [s.key]: e.target.value })} rows={s.rows} />
        </label>
      ))}
      <p className={`text-xs tabular-nums ${words > lim.max_words ? "font-medium text-destructive" : lim.min_words && words < lim.min_words ? "text-needs-foreground" : "text-muted-foreground"}`}>
        {lim.min_words ? `${words} words. Aim for ${lim.min_words} to ${lim.max_words}.` : `${words} of ${lim.max_words} words`}
      </p>
      {layout === "kb_brief" && (
        <label className="flex flex-col gap-1.5">
          <span className={FIELD_LABEL}>Note sent with the brief</span>
          <Textarea value={n} onChange={(e) => setN(e.target.value)} rows={4} />
          {lim.note_max_words && <span className={`text-xs tabular-nums ${noteWords > lim.note_max_words ? "font-medium text-destructive" : "text-muted-foreground"}`}>{noteWords} of {lim.note_max_words} words</span>}
        </label>
      )}
      <ErrorText error={error} />
      <div className="flex gap-2">
        <Button disabled={busy || tooLong} onClick={() => void post(`/api/assignments/${id}/edit`, layout === "kb_brief" ? { slots: draft, note: n, headings: heads } : { slots: draft }, () => setOpen(false))}>
          {busy ? "Saving..." : "Save new version"}
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </div>
  );
}

export function EmailEditor({ id, subject, body }: { id: string; subject: string; body: string }) {
  const [open, setOpen] = useState(false);
  const [s, setS] = useState(subject);
  const [b, setB] = useState(body);
  const { post, busy, error } = usePost();
  if (!open) return <Button variant="outline" size="sm" onClick={() => setOpen(true)}><Pencil aria-hidden />Edit</Button>;
  return (
    <div className="mt-2 space-y-2">
      <Input value={s} onChange={(e) => setS(e.target.value)} aria-label="Subject" />
      <Textarea value={b} onChange={(e) => setB(e.target.value)} rows={8} aria-label="Message" />
      <ErrorText error={error} />
      <div className="flex gap-2">
        <Button size="sm" disabled={busy} onClick={() => void post(`/api/outreach/${id}/edit`, { subject: s, body: b }, () => setOpen(false))}>
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </div>
  );
}

/** D211: a LinkedIn message has no subject. `max` shows a live count for the connection note. */
export function LinkedInEditor({ id, body, max }: { id: string; body: string; max?: number }) {
  const [open, setOpen] = useState(false);
  const [b, setB] = useState(body);
  const { post, busy, error } = usePost();
  if (!open) return <Button variant="outline" size="sm" onClick={() => setOpen(true)}><Pencil aria-hidden />Edit</Button>;
  const n = [...b.trim()].length;
  return (
    <div className="mt-2 space-y-2">
      <Textarea value={b} onChange={(e) => setB(e.target.value)} rows={5} aria-label="Message" />
      {max !== undefined && <p className={`text-xs tabular-nums ${n > max ? "font-medium text-needs-foreground" : "text-muted-foreground"}`}>{n} of {max} characters</p>}
      <ErrorText error={error} />
      <div className="flex gap-2">
        <Button size="sm" disabled={busy} onClick={() => void post(`/api/outreach/${id}/edit`, { subject: "", body: b }, () => setOpen(false))}>
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </div>
  );
}

export function Checklist({ items }: { items: string[] }) {
  const [done, setDone] = useState<number[]>([]);
  return (
    <ul className="space-y-2.5">
      {items.map((t, i) => (
        <li key={i}>
          <label className={CHOICE}><input type="checkbox" checked={done.includes(i)} onChange={() => setDone((d) => (d.includes(i) ? d.filter((x) => x !== i) : [...d, i]))} /> <span className={done.includes(i) ? "text-muted-foreground line-through" : undefined}>{t}</span></label>
        </li>
      ))}
    </ul>
  );
}
