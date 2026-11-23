"use client";

import { errorReference } from "@/lib/error-reference";

/**
 * The line to pass on to us, shown on an error page. The page path is read from the browser, where error pages render;
 * no router hook is used, because the top-level error page replaces the layout that provides them.
 */
export function ErrorDetails({ error }: { error: (Error & { digest?: string }) | null | undefined }) {
  const path = typeof window === "undefined" ? "" : window.location.pathname;
  return (
    <p className="mt-4 text-xs leading-relaxed opacity-80" suppressHydrationWarning>
      If you write to us about this, include this line: <span className="break-words font-mono">{errorReference(error, path)}</span>
    </p>
  );
}
