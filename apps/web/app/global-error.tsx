"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { ErrorDetails } from "@/components/error-details";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <html lang="en">
      <body className="mx-auto max-w-md px-4 py-16">
        <h1 className="text-2xl font-semibold">Something went wrong</h1>
        <p className="mt-2 text-neutral-700">We have been notified. Try again.</p>
        <ErrorDetails error={error} />
        <button onClick={reset} className="mt-6 rounded bg-neutral-900 px-4 py-2 text-white">
          Try again
        </button>
      </body>
    </html>
  );
}
