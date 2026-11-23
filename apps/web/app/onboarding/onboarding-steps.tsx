"use client";

import { useState } from "react";
import type { OfferedFunction, Preferences } from "@app/schemas";
import { ErrorText, usePost } from "@/components/client";
import { CHIP, FIELD_LABEL, HINT, SELECT } from "@/components/form-styles";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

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
    <div className="space-y-2 rounded-lg border border-dashed border-input bg-muted/40 p-4">
      <label className={`block ${FIELD_LABEL}`} htmlFor="cv">
        Your CV (PDF or Word, up to 5 MB)
      </label>
      <input
        id="cv"
        name="cv"
        type="file"
        accept=".pdf,.docx"
        disabled={busy}
        onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
        className="block w-full text-sm text-muted-foreground file:mr-3 file:cursor-pointer file:rounded-lg file:border file:border-solid file:border-input file:bg-card file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-foreground file:shadow-xs hover:file:bg-muted disabled:opacity-60"
      />
      {busy && (
        <p role="status" className="text-sm text-running-foreground">
          Uploading...
        </p>
      )}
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
      className="space-y-6"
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
        <legend className={FIELD_LABEL}>Your focus (pick one or both)</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {lanes.map((l) => (
            <label key={l} className={CHIP}>
              <input type="checkbox" checked={chosenLanes.includes(l)} onChange={() => toggle(chosenLanes, setChosenLanes, l)} /> {laneLabel(l)}
            </label>
          ))}
        </div>
        <p className={`mt-2 ${HINT}`}>Companies in the United States.</p>
      </fieldset>
      <fieldset>
        <legend className={FIELD_LABEL}>Company stage</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {STAGES.map(([v, l]) => (
            <label key={v} className={CHIP}><input type="checkbox" checked={stages.includes(v)} onChange={() => toggle(stages, setStages, v)} /> {l}</label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className={FIELD_LABEL}>Seniority you want</legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {LEVELS.map(([v, l]) => (
            <label key={v} className={CHIP}><input type="checkbox" checked={levels.includes(v)} onChange={() => toggle(levels, setLevels, v)} /> {l}</label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        {[
          ["preferred", "Preferred locations (comma separated, include Remote if you want it)", initial?.locations?.preferred?.join(", ") ?? "Remote"],
          ["relocation", "Cities you would move to", initial?.locations?.relocation_ok?.join(", ") ?? ""],
          ["excludedOnsite", "Cities you will not work onsite in", initial?.locations?.excluded_onsite?.join(", ") ?? ""],
          ["industriesIn", "Industries you want", initial?.industries_in?.join(", ") ?? ""],
          ["industriesOut", "Industries to avoid", initial?.industries_out?.join(", ") ?? ""],
          ["rolesOut", "Role types to skip (for example Sales, Recruiter)", initial?.role_families_out?.join(", ") ?? ""],
        ].map(([name, label, def]) => (
          <label key={name} className="flex flex-col justify-end gap-1.5">
            <span className={FIELD_LABEL}>{label}</span>
            <Input name={name} defaultValue={def} />
          </label>
        ))}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="flex flex-col justify-end gap-1.5">
          <span className={FIELD_LABEL}>Remote</span>
          <select name="remote" defaultValue={initial?.remote ?? "remote_or_hybrid"} className={SELECT}>
            <option value="remote_only">Remote only</option>
            <option value="remote_or_hybrid">Remote or hybrid</option>
            <option value="any">Any</option>
          </select>
        </label>
        <label className="flex flex-col justify-end gap-1.5">
          <span className={FIELD_LABEL}>Minimum years the role should ask for</span>
          <Input name="minYears" type="number" min={0} max={30} defaultValue={initial?.min_years_required ?? 5} />
        </label>
        <label className="flex flex-col justify-end gap-1.5">
          <span className={FIELD_LABEL}>Salary floor (optional)</span>
          <span className="flex items-center gap-2">
            <Input name="salary" type="number" min={0} defaultValue={initial?.salary_floor?.amount ?? ""} />
            <span className="text-sm text-muted-foreground">USD</span>
          </span>
        </label>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className={FIELD_LABEL}>Anything else we should know</span>
        <Textarea name="notes" defaultValue={initial?.notes ?? ""} rows={3} />
      </label>
      <ErrorText error={error} />
      {!chosenLanes.length && <p className="text-sm text-muted-foreground">Pick at least one focus to save.</p>}
      <Button type="submit" disabled={busy || !chosenLanes.length}>
        {busy ? "Saving..." : "Save preferences"}
      </Button>
    </form>
  );
}

export function PayButton({ localTest }: { localTest: boolean }) {
  const { post, busy, error } = usePost();
  return (
    <div className="space-y-2">
      <Button size="lg" disabled={busy} onClick={() => void post(localTest ? "/api/dev/test-subscription" : "/api/billing/checkout")}>
        {localTest ? "Activate local test subscription" : "Subscribe for $99 a month"}
      </Button>
      <p className={HINT}>Pay by Visa or Mastercard. Billed monthly in USD; cancel anytime.</p>
      {localTest && <p className={HINT}>Local test mode: no payment is taken (Razorpay keys are not set).</p>}
      <ErrorText error={error} />
    </div>
  );
}

export function StartButton() {
  const { post, busy, error } = usePost();
  return (
    <div className="space-y-2">
      <Button size="lg" disabled={busy} onClick={() => void post("/api/campaigns", undefined, () => (window.location.href = "/app"))}>
        {busy ? "Starting..." : "Start my search"}
      </Button>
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
  if (!open) return <Button variant="outline" size="sm" onClick={() => setOpen(true)}>Correct something</Button>;
  return (
    <div className="w-full space-y-4 rounded-lg border border-border bg-muted/40 p-4">
      <label className="flex flex-col gap-1.5"><span className={FIELD_LABEL}>Headline</span><Input value={h} onChange={(e) => setH(e.target.value)} /></label>
      {roles.map((r) => (
        <div key={r.id} className="space-y-2">
          <p className={FIELD_LABEL}>{r.title}, {r.employer}</p>
          {r.bullets.map((b) => (
            <div key={b.id} className="flex items-start gap-3">
              <Textarea value={texts[b.id]} onChange={(e) => setTexts({ ...texts, [b.id]: e.target.value })} disabled={removed.includes(b.id)} rows={2} className="disabled:opacity-40" />
              <label className="flex shrink-0 items-center gap-1.5 pt-2 text-xs text-muted-foreground"><input type="checkbox" checked={removed.includes(b.id)} onChange={() => setRemoved((x) => (x.includes(b.id) ? x.filter((y) => y !== b.id) : [...x, b.id]))} /> Remove</label>
            </div>
          ))}
        </div>
      ))}
      <p className={HINT}>Only fix what the reader got wrong. We tailor every CV from this text and never add facts.</p>
      <ErrorText error={error} />
      <div className="flex gap-2">
        <Button
          disabled={busy}
          onClick={() => void post("/api/cv/edit", { headline: h, bullets: Object.entries(texts).map(([id, text]) => ({ id, text, remove: removed.includes(id) })) }, () => setOpen(false))}
        >
          Save corrections
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </div>
  );
}

export function Waitlist() {
  const { post, error } = usePost();
  const [joined, setJoined] = useState<string[]>([]);
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted-foreground">Other functions are on the waitlist:</span>
      {(["bd", "sales", "marketing", "project_management", "hr"] as const).map((f) => (
        <Button key={f} variant="outline" size="xs" disabled={joined.includes(f)} onClick={async () => { if (await post("/api/waitlist", { function: f })) setJoined((j) => [...j, f]); }}>
          {joined.includes(f) ? "Joined" : { bd: "Business development", sales: "Sales", marketing: "Marketing", project_management: "Project management", hr: "HR" }[f]}
        </Button>
      ))}
      <ErrorText error={error} />
    </div>
  );
}
