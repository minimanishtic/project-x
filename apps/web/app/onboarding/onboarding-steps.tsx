"use client";

import { useState } from "react";
import type { OfferedFunction, Preferences } from "@app/schemas";
import { ErrorText, usePost } from "@/components/client";

export function CvUpload() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { post } = usePost();
  async function upload(file: File) {
    setError(null);
    const kind = file.name.toLowerCase().endsWith(".docx") ? "docx" : file.name.toLowerCase().endsWith(".pdf") ? "pdf" : null;
    if (!kind) return setError("Upload a PDF or a Word (.docx) file.");
    if (file.size > 5 * 1024 * 1024) return setError("This file is over 5 MB.");
    setBusy(true);
    try {
      const res = await fetch("/api/cv/upload-url", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind }) });
      const data = (await res.json()) as { signedUrl?: string; error?: string };
      if (!res.ok || !data.signedUrl) return setError(data.error ?? "Upload failed.");
      const put = await fetch(data.signedUrl, { method: "PUT", headers: { "content-type": file.type || "application/octet-stream" }, body: file });
      if (!put.ok) return setError("Upload failed. Try again.");
      await post("/api/cv/parse");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium" htmlFor="cv">
        Your CV (PDF or Word, up to 5 MB)
      </label>
      <input id="cv" name="cv" type="file" accept=".pdf,.docx" disabled={busy} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
      {busy && <p className="text-sm text-neutral-600">Uploading...</p>}
      <ErrorText error={error} />
    </div>
  );
}

const STAGES = [
  ["seed", "Seed"], ["series_a", "Series A"], ["series_b", "Series B"], ["series_c", "Series C"], ["growth", "Growth"], ["public", "Public"], ["gcc", "Global capability centre"],
] as const;
const LEVELS = [
  ["senior_ic", "Senior individual contributor"], ["manager", "Manager"], ["senior_manager", "Senior manager"], ["director", "Director"], ["head", "Head of"], ["vp", "VP"], ["c_level", "C-level"],
] as const;

const list = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
// Engine lane ids read as words: "product_marketing" -> "Product marketing".
const laneLabel = (l: string) => l.charAt(0).toUpperCase() + l.slice(1).replace(/_/g, " ");

// US only at launch (S.4, D99): no market choice and no INR. Lanes are the engine's own (C3).
export function PreferencesForm({ initial, fn, lanes }: { initial: Partial<Preferences> | null; fn: OfferedFunction; lanes: string[] }) {
  const { post, busy, error } = usePost();
  const known = (initial?.target_lanes ?? []).filter((l) => lanes.includes(l));
  const [chosenLanes, setChosenLanes] = useState<string[]>(known.length ? known : lanes.slice(0, 1));
  const [stages, setStages] = useState<string[]>(initial?.company_stages ?? ["series_a", "series_b", "series_c"]);
  const [levels, setLevels] = useState<string[]>(initial?.seniority_levels ?? ["senior_ic", "manager"]);
  const toggle = (xs: string[], set: (v: string[]) => void, v: string) => set(xs.includes(v) ? xs.filter((x) => x !== v) : [...xs, v]);
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const floor = Number(f.get("salary") || 0);
        void post("/api/profile", {
          function: fn,
          preferences: {
            target_markets: ["US"],
            locations: { preferred: list(String(f.get("preferred") ?? "")), relocation_ok: list(String(f.get("relocation") ?? "")), excluded_onsite: list(String(f.get("excludedOnsite") ?? "")) },
            remote: f.get("remote"),
            seniority_levels: levels,
            min_years_required: Number(f.get("minYears") || 0) || null,
            company_stages: stages,
            industries_in: list(String(f.get("industriesIn") ?? "")),
            industries_out: list(String(f.get("industriesOut") ?? "")),
            role_families_out: list(String(f.get("rolesOut") ?? "")),
            target_lanes: chosenLanes,
            salary_floor: floor > 0 ? { amount: floor, currency: "USD" } : null,
            notes: String(f.get("notes") ?? ""),
          },
        });
      }}
    >
      <fieldset>
        <legend className="text-sm font-medium">Your focus (pick one or both)</legend>
        {lanes.map((l) => (
          <label key={l} className="mr-4 text-sm">
            <input type="checkbox" checked={chosenLanes.includes(l)} onChange={() => toggle(chosenLanes, setChosenLanes, l)} /> {laneLabel(l)}
          </label>
        ))}
        <p className="mt-1 text-xs text-neutral-500">Companies in the United States.</p>
      </fieldset>
      <fieldset>
        <legend className="text-sm font-medium">Company stage</legend>
        <div className="flex flex-wrap gap-3">
          {STAGES.map(([v, l]) => (
            <label key={v} className="text-sm"><input type="checkbox" checked={stages.includes(v)} onChange={() => toggle(stages, setStages, v)} /> {l}</label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="text-sm font-medium">Seniority you want</legend>
        <div className="flex flex-wrap gap-3">
          {LEVELS.map(([v, l]) => (
            <label key={v} className="text-sm"><input type="checkbox" checked={levels.includes(v)} onChange={() => toggle(levels, setLevels, v)} /> {l}</label>
          ))}
        </div>
      </fieldset>
      {[
        ["preferred", "Preferred locations (comma separated, include Remote if you want it)", initial?.locations?.preferred?.join(", ") ?? "Remote"],
        ["relocation", "Cities you would move to", initial?.locations?.relocation_ok?.join(", ") ?? ""],
        ["excludedOnsite", "Cities you will not work onsite in", initial?.locations?.excluded_onsite?.join(", ") ?? ""],
        ["industriesIn", "Industries you want", initial?.industries_in?.join(", ") ?? ""],
        ["industriesOut", "Industries to avoid", initial?.industries_out?.join(", ") ?? ""],
        ["rolesOut", "Role types to skip (for example Sales, Recruiter)", initial?.role_families_out?.join(", ") ?? ""],
      ].map(([name, label, def]) => (
        <label key={name} className="block text-sm">
          <span className="font-medium">{label}</span>
          <input name={name} defaultValue={def} className="mt-1 block w-full rounded border border-neutral-300 px-2 py-1.5" />
        </label>
      ))}
      <div className="flex flex-wrap gap-4">
        <label className="text-sm">
          <span className="font-medium">Remote</span>
          <select name="remote" defaultValue={initial?.remote ?? "remote_or_hybrid"} className="ml-2 rounded border border-neutral-300 px-2 py-1">
            <option value="remote_only">Remote only</option>
            <option value="remote_or_hybrid">Remote or hybrid</option>
            <option value="any">Any</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="font-medium">Minimum years the role should ask for</span>
          <input name="minYears" type="number" min={0} max={30} defaultValue={initial?.min_years_required ?? 5} className="ml-2 w-16 rounded border border-neutral-300 px-2 py-1" />
        </label>
        <label className="text-sm">
          <span className="font-medium">Salary floor (optional)</span>
          <input name="salary" type="number" min={0} defaultValue={initial?.salary_floor?.amount ?? ""} className="ml-2 w-28 rounded border border-neutral-300 px-2 py-1" />
          <span className="ml-1">USD</span>
        </label>
      </div>
      <label className="block text-sm">
        <span className="font-medium">Anything else we should know</span>
        <textarea name="notes" defaultValue={initial?.notes ?? ""} rows={3} className="mt-1 block w-full rounded border border-neutral-300 px-2 py-1.5" />
      </label>
      <ErrorText error={error} />
      {!chosenLanes.length && <p className="text-sm text-neutral-600">Pick at least one focus to save.</p>}
      <button disabled={busy || !chosenLanes.length} className="rounded bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-50">
        {busy ? "Saving..." : "Save preferences"}
      </button>
    </form>
  );
}

export function PayButton({ localTest }: { localTest: boolean }) {
  const { post, busy, error } = usePost();
  return (
    <div className="space-y-2">
      <button
        disabled={busy}
        onClick={() => void post(localTest ? "/api/dev/test-subscription" : "/api/billing/checkout")}
        className="rounded bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-50"
      >
        {localTest ? "Activate local test subscription" : "Subscribe for $99 a month"}
      </button>
      <p className="text-xs text-neutral-600">Pay by Visa or Mastercard. Billed monthly in USD; cancel anytime.</p>
      {localTest && <p className="text-xs text-neutral-500">Local test mode: no payment is taken (Razorpay keys are not set).</p>}
      <ErrorText error={error} />
    </div>
  );
}

export function StartButton() {
  const { post, busy, error } = usePost();
  return (
    <div className="space-y-2">
      <button disabled={busy} onClick={() => void post("/api/campaigns", undefined, () => (window.location.href = "/app"))} className="rounded bg-neutral-900 px-4 py-2 text-sm text-white disabled:opacity-50">
        {busy ? "Starting..." : "Start my search"}
      </button>
      <ErrorText error={error} />
    </div>
  );
}

export function CvEditor({ headline, roles }: { headline: string | null; roles: { id: string; title: string; employer: string; bullets: { id: string; text: string }[] }[] }) {
  const { post, busy, error } = usePost();
  const [open, setOpen] = useState(false);
  const [h, setH] = useState(headline ?? "");
  const [texts, setTexts] = useState<Record<string, string>>(Object.fromEntries(roles.flatMap((r) => r.bullets.map((b) => [b.id, b.text]))));
  const [removed, setRemoved] = useState<string[]>([]);
  if (!open) return <button onClick={() => setOpen(true)} className="rounded border border-neutral-300 px-3 py-1.5 text-sm">Correct something</button>;
  return (
    <div className="space-y-3">
      <label className="block text-sm"><span className="font-medium">Headline</span><input value={h} onChange={(e) => setH(e.target.value)} className="mt-1 w-full rounded border border-neutral-300 px-2 py-1" /></label>
      {roles.map((r) => (
        <div key={r.id} className="space-y-1">
          <p className="text-sm font-medium">{r.title}, {r.employer}</p>
          {r.bullets.map((b) => (
            <div key={b.id} className="flex gap-2">
              <textarea value={texts[b.id]} onChange={(e) => setTexts({ ...texts, [b.id]: e.target.value })} disabled={removed.includes(b.id)} rows={2} className="w-full rounded border border-neutral-300 p-1.5 text-sm disabled:opacity-40" />
              <label className="text-xs"><input type="checkbox" checked={removed.includes(b.id)} onChange={() => setRemoved((x) => (x.includes(b.id) ? x.filter((y) => y !== b.id) : [...x, b.id]))} /> Remove</label>
            </div>
          ))}
        </div>
      ))}
      <p className="text-xs text-neutral-500">Only fix what the reader got wrong. We tailor every CV from this text and never add facts.</p>
      <ErrorText error={error} />
      <button
        disabled={busy}
        onClick={() => void post("/api/cv/edit", { headline: h, bullets: Object.entries(texts).map(([id, text]) => ({ id, text, remove: removed.includes(id) })) }, () => setOpen(false))}
        className="rounded bg-neutral-900 px-3 py-1.5 text-sm text-white"
      >
        Save corrections
      </button>
    </div>
  );
}

export function Waitlist() {
  const { post, error } = usePost();
  const [joined, setJoined] = useState<string[]>([]);
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-neutral-600">Other functions are on the waitlist:</span>
      {(["bd", "sales", "marketing", "project_management", "hr"] as const).map((f) => (
        <button key={f} disabled={joined.includes(f)} onClick={async () => { if (await post("/api/waitlist", { function: f })) setJoined((j) => [...j, f]); }} className="rounded border border-neutral-300 px-2 py-0.5 text-xs disabled:opacity-50">
          {joined.includes(f) ? "Joined" : { bd: "Business development", sales: "Sales", marketing: "Marketing", project_management: "Project management", hr: "HR" }[f]}
        </button>
      ))}
      <ErrorText error={error} />
    </div>
  );
}
