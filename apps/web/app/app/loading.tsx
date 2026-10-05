export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="space-y-3">
      <div className="h-6 w-48 animate-pulse rounded bg-neutral-200" />
      <div className="h-24 animate-pulse rounded bg-neutral-200" />
      <span className="sr-only">Loading</span>
    </div>
  );
}
