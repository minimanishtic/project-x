"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { ErrorDetails } from "@/components/error-details";
import { Button } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // Reported like the top-level error page does; before 2026-11-21 an error caught here was shown and never sent.
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <div role="alert" className="rounded-xl border border-failed-border bg-failed p-5 text-failed-foreground">
      <p className="font-semibold">This page did not load.</p>
      <p className="mt-1 text-sm leading-relaxed">Your search keeps running. Try again; if it keeps failing, our team has been notified.</p>
      <ErrorDetails error={error} />
      <Button onClick={reset} className="mt-4">Try again</Button>
    </div>
  );
}
