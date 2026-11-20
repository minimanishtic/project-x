import Link from "next/link";
import type { ReactNode } from "react";
import { PRODUCT_NAME } from "@app/core/config";
import { AccountMenu } from "@/components/account-menu";
import { requireUser } from "@/lib/auth";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser("/app");
  return (
    <div className="min-h-screen bg-neutral-50">
      <nav className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-4 px-4 py-3 text-sm">
          <Link href="/app" className="font-semibold">{PRODUCT_NAME}</Link>
          <Link href="/app">Dashboard</Link>
          <Link href="/app/shortlist">Shortlist</Link>
          <Link href="/app/pipeline">Pipeline</Link>
          <Link href="/app/settings">Settings</Link>
          <AccountMenu email={user.email} />
        </div>
      </nav>
      <div className="mx-auto max-w-4xl px-4 py-8">{children}</div>
    </div>
  );
}
