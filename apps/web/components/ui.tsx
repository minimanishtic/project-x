import Link from "next/link";
import type { ReactNode } from "react";

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-lg border border-neutral-200 bg-white p-4 ${className}`}>{children}</div>;
}

export function PageTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {sub && <p className="mt-1 text-neutral-700">{sub}</p>}
    </div>
  );
}

/** Every async state is visible (CLAUDE.md): queued, running, needs you, retrying, failed, done. */
const STATUS: Record<string, { label: string; tone: string }> = {
  proposed: { label: "Needs you", tone: "bg-amber-100 text-amber-900" },
  researching: { label: "Running: research", tone: "bg-blue-100 text-blue-900" },
  await_g3: { label: "Needs you: assignment", tone: "bg-amber-100 text-amber-900" },
  await_g4: { label: "Needs you: roles and CV", tone: "bg-amber-100 text-amber-900" },
  enriching: { label: "Running: finding contacts", tone: "bg-blue-100 text-blue-900" },
  drafting: { label: "Running: writing emails", tone: "bg-blue-100 text-blue-900" },
  await_g5: { label: "Needs you: emails", tone: "bg-amber-100 text-amber-900" },
  sending: { label: "Sending", tone: "bg-blue-100 text-blue-900" },
  tracking: { label: "Sent: tracking replies", tone: "bg-green-100 text-green-900" },
  done: { label: "Done", tone: "bg-green-100 text-green-900" },
  failed: { label: "Failed: our team is on it", tone: "bg-red-100 text-red-900" },
  rejected: { label: "Skipped", tone: "bg-neutral-100 text-neutral-700" },
  no_contact_available: { label: "No contact available this cycle", tone: "bg-neutral-100 text-neutral-700" },
  queued: { label: "Queued", tone: "bg-neutral-100 text-neutral-700" },
};

export function StatusPill({ status }: { status: string }) {
  const s = STATUS[status] ?? { label: status, tone: "bg-neutral-100 text-neutral-700" };
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${s.tone}`}>{s.label}</span>;
}

export function ButtonLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-block rounded bg-neutral-900 px-4 py-2 text-sm text-white">
      {children}
    </Link>
  );
}

export function Source({ url, date }: { url: string; date: string }) {
  let host = url;
  try {
    host = new URL(url).hostname;
  } catch {
    /* keep raw */
  }
  return (
    <a href={url} target="_blank" rel="noreferrer" className="text-xs text-neutral-500 underline">
      {host}, {date.slice(0, 10)}
    </a>
  );
}
