import Link from "next/link";
import { Wordmark } from "@/components/brand";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** The top of every public page. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/90 backdrop-blur">
      <nav aria-label="Main" className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
        <Wordmark />
        <div className="flex items-center gap-1 text-sm sm:gap-2">
          <Link href="/pricing" className={buttonVariants({ variant: "ghost" })}>
            Pricing
          </Link>
          <Link href="/login" className={buttonVariants({ variant: "ghost" })}>
            Sign in
          </Link>
          <Link href="/signup" className={cn(buttonVariants(), "hidden sm:inline-flex")}>
            Create account
          </Link>
        </div>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-border">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-muted-foreground sm:px-6">
        <p>We never promise replies, interviews or offers. You approve every step.</p>
        <div className="flex gap-5">
          <Link href="/pricing" className="hover:text-foreground">Pricing</Link>
          <Link href="/terms" className="hover:text-foreground">Terms</Link>
          <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
        </div>
      </div>
    </footer>
  );
}

/** Marks copy that is not final. Stays until the founder or a lawyer has signed the words off. */
export function DraftBanner({ what }: { what: string }) {
  return (
    <p className="mb-8 inline-block rounded-full border border-needs-border bg-needs px-3 py-1 text-xs font-medium text-needs-foreground">
      DRAFT: needs {what}. Not final copy.
    </p>
  );
}
