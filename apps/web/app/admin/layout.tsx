import Link from "next/link";
import type { ReactNode } from "react";
import { AccountMenu } from "@/components/account-menu";
import { requireAdmin } from "@/lib/auth";

// Every /admin page is gated on the server by the profiles.role check (SPEC 8). Non-admins get a 404.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await requireAdmin();
  return (
    <div className="mx-auto max-w-5xl px-4 py-8">
      <nav className="mb-8 flex flex-wrap items-center gap-4 border-b border-neutral-200 pb-4 text-sm">
        <span className="font-semibold">Admin</span>
        <Link href="/admin">Overview</Link>
        <Link href="/admin/qa">QA queue</Link>
        <Link href="/admin/metrics">Metrics</Link>
        <Link href="/admin/engines">Engines</Link>
        <span className="text-neutral-500">Contact emails and held drafts are visible here only (admin, server side).</span>
        <AccountMenu email={user.email} />
      </nav>
      {children}
    </div>
  );
}
