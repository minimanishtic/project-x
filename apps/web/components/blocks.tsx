// The building blocks every page is made of (D241). Server components: no state, no browser code.
// Colours come from the five states and the surface tokens in app/globals.css, never from fixed palette names.
import Link from "next/link";
import type { ReactNode } from "react";
import { Check, ChevronLeft } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { COMPANY_STATUS, MESSAGE_STATUS, type Tone } from "@/lib/status-labels";
import { cn } from "@/lib/utils";

/** Fill, text and line for each state. */
export const TONE: Record<Tone, string> = {
  needs: "border-needs-border bg-needs text-needs-foreground",
  running: "border-running-border bg-running text-running-foreground",
  done: "border-done-border bg-done text-done-foreground",
  failed: "border-failed-border bg-failed text-failed-foreground",
  idle: "border-idle-border bg-idle text-idle-foreground",
};

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={cn("rounded-xl border border-border bg-card p-5 shadow-xs sm:p-6", className)}>{children}</div>;
}

/** The heading of a card, with an optional line under it. */
export function CardTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div>
      <h2 className="text-base font-semibold tracking-tight">{children}</h2>
      {sub && <p className="mt-1 text-sm text-muted-foreground">{sub}</p>}
    </div>
  );
}

/** The top of a page: where you came from, the title, a line of help, and anything that sits beside the title. */
export function PageTitle({ title, sub, back, children }: { title: string; sub?: ReactNode; back?: { href: string; label: string }; children?: ReactNode }) {
  return (
    <div className="mb-6">
      {back && (
        <Link href={back.href} className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeft className="size-4" aria-hidden />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-[1.75rem]">{title}</h1>
        {children}
      </div>
      {sub && <p className="mt-2 max-w-3xl text-[0.9375rem] leading-relaxed text-muted-foreground">{sub}</p>}
    </div>
  );
}

/** A small label in one of the five states, with a dot that pulses while something is running. */
export function Pill({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium", TONE[tone], className)}>
      <span className={cn("size-1.5 shrink-0 rounded-full bg-current", tone === "running" && "animate-pulse")} aria-hidden />
      {children}
    </span>
  );
}

export function StatusPill({ status }: { status: string }) {
  const s = COMPANY_STATUS[status] ?? { label: status, tone: "idle" as Tone };
  return <Pill tone={s.tone}>{s.label}</Pill>;
}

/** The status of one message, in the user's words. */
export function MessagePill({ status }: { status: string }) {
  const s = MESSAGE_STATUS[status] ?? { label: status, tone: "idle" as Tone };
  return <Pill tone={s.tone}>{s.label}</Pill>;
}

/** Who a message is for: initials, the name, a line about them, and anything that sits at the far end of the row. */
export function Person({ name, detail, children }: { name: string; detail?: ReactNode; children?: ReactNode }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
      <div className="flex min-w-0 items-center gap-3">
        <span aria-hidden className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
          {initials}
        </span>
        <p className="min-w-0 text-sm leading-snug">
          <span className="font-medium">{name}</span>
          {detail && <span className="block text-muted-foreground [overflow-wrap:anywhere]">{detail}</span>}
        </p>
      </div>
      {children}
    </div>
  );
}

/** A boxed message in one of the five states. Pass `role` only when it must be read out ("status", "alert"). */
export function Callout({ tone = "idle", title, children, role, className }: { tone?: Tone; title?: ReactNode; children?: ReactNode; role?: "status" | "alert"; className?: string }) {
  return (
    <div role={role} className={cn("rounded-lg border px-4 py-3 text-sm leading-relaxed", TONE[tone], className)}>
      {title && <p className="font-medium">{title}</p>}
      {children && <div className={title ? "mt-1" : undefined}>{children}</div>}
    </div>
  );
}

/** A link that looks like a button. */
export function ButtonLink({ href, children, variant = "default", size = "default", className, external = false }: { href: string; children: ReactNode; variant?: "default" | "outline" | "secondary" | "ghost"; size?: "default" | "sm" | "lg"; className?: string; external?: boolean }) {
  const cls = cn(buttonVariants({ variant, size }), className);
  if (external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={cls}>
      {children}
    </Link>
  );
}

export function Source({ url, date }: { url: string; date: string }) {
  let host = url;
  try {
    host = new URL(url).hostname.replace(/^www\./, "");
  } catch {
    /* keep raw */
  }
  return (
    <a href={url} target="_blank" rel="noreferrer" className="whitespace-nowrap text-xs text-muted-foreground underline decoration-border underline-offset-2 hover:text-foreground">
      {host}, {date.slice(0, 10)}
    </a>
  );
}

/** One number with what it counts. */
export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
    </div>
  );
}

/** What a page says when there is nothing to show yet. */
export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-xl border border-dashed border-border bg-card/60 px-5 py-8 text-center text-sm text-muted-foreground">{children}</div>;
}

const STAGES = [
  ["Research", ["researching"]],
  ["Assignment", ["await_g3"]],
  ["Roles and CV", ["await_g4"]],
  ["Contacts", ["enriching"]],
  ["Messages", ["drafting", "await_g5"]],
  ["Sent", ["sending", "tracking", "done"]],
] as const;

/** Per-company stage tracker (BUILD_PLAN 3.5): the steps behind are ticked, the current one is filled. */
export function StageTracker({ status }: { status: string }) {
  const at = STAGES.findIndex(([, s]) => (s as readonly string[]).includes(status));
  if (at < 0) return null;
  return (
    <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs" aria-label="Progress">
      {STAGES.map(([label], i) => (
        <li key={label} className="flex items-center gap-1.5" aria-current={i === at ? "step" : undefined}>
          {i > 0 && <span className={cn("h-px w-3 sm:w-5", i <= at ? "bg-primary/40" : "bg-border")} aria-hidden />}
          <span
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium",
              i < at && "text-done-foreground",
              i === at && "bg-primary text-primary-foreground",
              i > at && "text-muted-foreground",
            )}
          >
            {i < at && <Check className="size-3" aria-hidden />}
            {label}
          </span>
        </li>
      ))}
    </ol>
  );
}
