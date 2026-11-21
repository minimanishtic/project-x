"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { ErrorDetails } from "@/components/error-details";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // Reported like the top-level error page does; before 2026-11-21 an error caught here was shown and never sent.
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <div role="alert" className="rounded border border-red-200 bg-red-50 p-4">
      <p className="font-medium text-red-900">This page did not load.</p>
      <p className="mt-1 text-sm text-red-800">Your search keeps running. Try again; if it keeps failing, our team has been notified.</p>
      <ErrorDetails error={error} />
      <button onClick={reset} className="mt-3 rounded bg-neutral-900 px-3 py-1.5 text-sm text-white">Try again</button>
    </div>
  );
}
