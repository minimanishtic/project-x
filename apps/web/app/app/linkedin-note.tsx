"use client";

import { useId, useState } from "react";
import { ErrorText, usePost } from "@/components/client";
import { Button } from "@/components/ui/button";

/** Why the note is a choice. Shown in the tooltip and under the account question. */
export const NOTE_WHY =
  "A free LinkedIn account can add a note to only a few invitations a month; Premium can add one to every invitation. In published data, invitations without a note were accepted about as often as ones with a note. Tick the box to send this invitation with its note, or untick it to send without.";

/**
 * A small "?" that shows its text on hover and on keyboard focus, and keeps it open when pressed (touch screens).
 * The text is placed against the nearest parent with "relative" (the row the "?" sits in), from that row's left edge
 * and no wider than it, so on a phone it never runs past the edge of the screen.
 */
export function Tooltip({ text }: { text: string }) {
  const id = useId();
  const [pinned, setPinned] = useState(false);
  return (
    <span className="group inline-block">
      <button
        type="button"
        aria-label="Why is this a choice?"
        aria-describedby={id}
        aria-expanded={pinned}
        onClick={() => setPinned((p) => !p)}
        className="inline-flex size-5 items-center justify-center rounded-full border border-input bg-card text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        ?
      </button>
      <span
        id={id}
        role="tooltip"
        className={`absolute left-0 top-full z-10 mt-1.5 w-72 max-w-full rounded-lg border border-border bg-popover p-3 text-xs leading-relaxed text-popover-foreground shadow-md ${pinned ? "block" : "hidden group-focus-within:block group-hover:block"}`}
      >
        {text}
      </span>
    </span>
  );
}

/** Asked once, on the first page of LinkedIn messages: free or Premium. Shown small afterwards, with a way to change it. */
export function LinkedInPlanChoice({ plan }: { plan: "free" | "premium" | null }) {
  const { post, busy, error } = usePost();
  const [changing, setChanging] = useState(false);
  const choose = (p: "free" | "premium") => void post("/api/profile/linkedin-plan", { plan: p }, () => setChanging(false));
  if (plan && !changing) {
    return (
      <p className="text-sm leading-relaxed text-muted-foreground">
        Your LinkedIn account: <span className="font-medium text-foreground">{plan === "premium" ? "Premium" : "Free"}</span>.{" "}
        {plan === "premium" ? "Invitations go with a note unless you untick it." : "Invitations go without a note unless you tick it."}{" "}
        <button type="button" onClick={() => setChanging(true)} className="link">
          Change
        </button>
      </p>
    );
  }
  return (
    <div role="group" aria-label="Your LinkedIn account" className="space-y-2">
      <p className="font-semibold tracking-tight">Is your LinkedIn account free or Premium?</p>
      <p className="text-sm leading-relaxed text-muted-foreground">
        A free account can add a note to only a few invitations a month; Premium can add one to every invitation. We use your answer to decide which invitations start with a note. You can change each one.
      </p>
      <div className="flex gap-2">
        <Button type="button" variant="outline" disabled={busy} onClick={() => choose("free")}>
          Free
        </Button>
        <Button type="button" variant="outline" disabled={busy} onClick={() => choose("premium")}>
          Premium
        </Button>
      </div>
      <ErrorText error={error} />
    </div>
  );
}

/** The tick box on one invitation: send it with its note, or without. Saved as soon as it is changed. */
export function NoteChoice({ id, included, locked }: { id: string; included: boolean; locked: boolean }) {
  const { post, busy, error } = usePost();
  // The box changes as soon as it is pressed; the page follows once the choice is saved. If saving fails it goes back.
  const [shown, setShown] = useState(included);
  const [saved, setSaved] = useState(included);
  if (saved !== included) {
    // The saved value changed under us (a refresh, or the account answer changed): show it.
    setSaved(included);
    setShown(included);
  }
  const change = async (include: boolean) => {
    setShown(include);
    if (!(await post(`/api/outreach/${id}/note`, { include }))) setShown(included);
  };
  return (
    <div className="mt-2">
      <div className="relative flex items-center gap-2 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={shown} disabled={busy || locked} onChange={(e) => void change(e.target.checked)} />
          Send this invitation with a note
        </label>
        <Tooltip text={NOTE_WHY} />
      </div>
      <ErrorText error={error} />
    </div>
  );
}
