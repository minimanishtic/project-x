"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LayoutDashboard, ListChecks, LogOut, Menu, Send, Settings } from "lucide-react";
import { signOut } from "@/app/login/actions";
import { Wordmark } from "@/components/brand";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/** The four places in the product. A company's pages belong to the dashboard, where its list is. */
const NAV = [
  { href: "/app", label: "Dashboard", icon: LayoutDashboard, match: (p: string) => p === "/app" || p.startsWith("/app/company/") },
  { href: "/app/shortlist", label: "Shortlist", icon: ListChecks, match: (p: string) => p.startsWith("/app/shortlist") },
  { href: "/app/pipeline", label: "Pipeline", icon: Send, match: (p: string) => p.startsWith("/app/pipeline") },
  { href: "/app/settings", label: "Settings", icon: Settings, match: (p: string) => p.startsWith("/app/settings") },
] as const;

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {NAV.map(({ href, label, icon: Icon, match }) => {
        const active = match(pathname);
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active ? "bg-accent text-accent-foreground" : "text-sidebar-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Which account is signed in, and the way out. */
function Account({ email }: { email: string | null }) {
  return (
    <div className="border-t border-sidebar-border pt-3">
      {email && (
        <p className="truncate px-3 text-xs text-muted-foreground" title={email}>
          {email}
        </p>
      )}
      <form action={signOut} className="mt-1">
        <Button type="submit" variant="ghost" size="sm" className="w-full justify-start gap-2.5 px-3 text-sidebar-foreground">
          <LogOut className="size-4" aria-hidden />
          Sign out
        </Button>
      </form>
    </div>
  );
}

/**
 * The frame around every signed-in page: a sidebar on wide screens, a top bar with a menu on phones.
 * Only one of the two is ever in the page, so a screen reader meets each link once.
 */
export function AppShell({ email, children }: { email: string | null; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-screen flex-col justify-between border-r border-sidebar-border bg-sidebar px-3 py-5 lg:flex">
        <div>
          <Wordmark href="/app" className="px-3" />
          <div className="mt-6">
            <NavLinks />
          </div>
        </div>
        <Account email={email} />
      </aside>

      <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur lg:hidden">
        <Wordmark href="/app" />
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger render={<Button variant="outline" size="icon" aria-label="Open menu" />}>
            <Menu aria-hidden />
          </SheetTrigger>
          <SheetContent side="left" className="w-72 bg-sidebar p-0">
            <SheetHeader>
              <SheetTitle>Menu</SheetTitle>
              <SheetDescription className="sr-only">Move around the product, or sign out.</SheetDescription>
            </SheetHeader>
            <div className="flex flex-1 flex-col justify-between px-3 pb-5">
              <NavLinks onNavigate={() => setOpen(false)} />
              <Account email={email} />
            </div>
          </SheetContent>
        </Sheet>
      </header>

      <div className="min-w-0">
        <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 sm:py-8 lg:px-10 lg:py-10">{children}</div>
      </div>
    </div>
  );
}
