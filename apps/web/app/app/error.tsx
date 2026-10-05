"use client";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div role="alert" className="rounded border border-red-200 bg-red-50 p-4">
      <p className="font-medium text-red-900">This page did not load.</p>
      <p className="mt-1 text-sm text-red-800">Your search keeps running. Try again; if it keeps failing, our team has been notified.</p>
      <button onClick={reset} className="mt-3 rounded bg-neutral-900 px-3 py-1.5 text-sm text-white">Try again</button>
    </div>
  );
}
