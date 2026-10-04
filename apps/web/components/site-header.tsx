import Link from "next/link";
import { PRODUCT_NAME } from "@app/core/config";

export function SiteHeader() {
  return (
    <header className="border-b border-neutral-200">
      <nav className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4">
        <Link href="/" className="font-semibold">
          {PRODUCT_NAME}
        </Link>
        <div className="flex gap-4 text-sm">
          <Link href="/pricing">Pricing</Link>
          <Link href="/login">Sign in</Link>
        </div>
      </nav>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-neutral-200">
      <div className="mx-auto flex max-w-4xl gap-4 px-4 py-6 text-sm text-neutral-600">
        <Link href="/terms">Terms</Link>
        <Link href="/privacy">Privacy</Link>
      </div>
    </footer>
  );
}

export function DraftBanner({ what }: { what: string }) {
  return (
    <p className="mb-6 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      DRAFT: needs {what}. Not final copy.
    </p>
  );
}
