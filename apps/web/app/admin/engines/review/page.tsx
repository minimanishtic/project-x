// Founder review checklist for the PMM engine's DRAFT items (D149, Q49). Ticks are stored in engine_reviews; engine.yaml
// is updated by hand afterwards (draft: false, or the requested change), then pnpm engines:bundle.
import Link from "next/link";
import { loadBundledEngine } from "@app/engines";
import { adminDb } from "@/lib/admin-db";
import { requireAdmin } from "@/lib/auth";
import { loadReviews, reviewItems, type ReviewItem, type ReviewRow } from "@/lib/engine-review";
import { reviewItemAction } from "../../actions";
import { ReviewForm } from "./review-form";

export const dynamic = "force-dynamic";

const FN = "pmm";

function state(it: ReviewItem, r: ReviewRow | undefined): { label: string; cls: string; done: boolean } {
  if (!r || r.status === "open") return { label: "Open", cls: "bg-neutral-100 text-neutral-700", done: false };
  if (r.content_hash !== it.hash) return { label: "Changed since review", cls: "bg-red-100 text-red-800", done: false };
  if (r.status === "approved") return { label: "Approved", cls: "bg-green-100 text-green-800", done: true };
  // Still to review: a change was asked for, so it needs another look once the engine is updated (not done).
  return { label: "Needs change", cls: "bg-amber-100 text-amber-800", done: false };
}

export default async function EngineReview({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  await requireAdmin();
  const show = (await searchParams).show === "open" ? "open" : "all";
  const engine = loadBundledEngine(FN);
  const items = reviewItems(engine);
  const reviews = await loadReviews(adminDb(), FN);
  const rows = items.map((it) => ({ it, r: reviews.get(it.key), s: state(it, reviews.get(it.key)) }));
  const tally = (blocking: boolean) => {
    const xs = rows.filter((x) => x.it.blocking === blocking);
    return { done: xs.filter((x) => x.s.done).length, total: xs.length, approved: xs.filter((x) => x.s.label === "Approved").length, change: xs.filter((x) => x.s.label === "Needs change").length };
  };
  const b = tally(true);
  const o = tally(false);
  const groups = [...new Set(items.map((x) => x.group))];

  return (
    <main className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">PMM engine review</h1>
        <p className="text-sm text-neutral-700">
          Engine {engine.config.version}. Each item is cited to the research but not yet reviewed. Approve it as written, or mark it as needing a change and say what. Your ticks are saved here; the engine file is updated from them afterwards. An item edited after your review shows as changed and needs a new look.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Progress label="Release-blocking items (Q49)" t={b} />
          <Progress label="Other open values" t={o} />
        </div>
        <div className="flex gap-4 text-sm">
          <Link href="/admin/engines/review" className={show === "all" ? "font-semibold" : "underline"}>All items</Link>
          <Link href="/admin/engines/review?show=open" className={show === "open" ? "font-semibold" : "underline"}>Still to review</Link>
          <Link href="/admin/engines" className="underline">Back to Engines</Link>
        </div>
      </div>

      {groups.map((g) => {
        const gs = rows.filter((x) => x.it.group === g);
        const visible = show === "open" ? gs.filter((x) => !x.s.done) : gs;
        return (
          <section key={g} className="space-y-3">
            <h2 className="border-b border-neutral-200 pb-1 font-semibold">
              {g} <span className="text-sm font-normal text-neutral-600">{gs.filter((x) => x.s.done).length} of {gs.length} approved</span>
            </h2>
            {visible.length === 0 && <p className="text-sm text-neutral-600">All approved.</p>}
            {visible.map(({ it, r, s }) => (
              <article key={it.key} className="space-y-2 rounded border border-neutral-200 p-3">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-medium">{it.title}</h3>
                  <span className={`shrink-0 rounded px-2 py-0.5 text-xs ${s.cls}`}>{s.label}</span>
                </div>
                {it.lines.map((l, i) => (
                  <p key={i} className="whitespace-pre-wrap text-sm text-neutral-800">{l}</p>
                ))}
                {it.source && <p className="text-xs text-neutral-500">Source: {it.source}</p>}
                {r && r.status !== "open" && (
                  <p className="text-xs text-neutral-500">Reviewed {r.reviewed_at.slice(0, 10)} on engine {r.engine_version}{r.note ? `. Note: ${r.note}` : ""}</p>
                )}
                <ReviewForm action={reviewItemAction} fn={FN} itemKey={it.key} note={r?.note ?? ""} />
              </article>
            ))}
          </section>
        );
      })}
    </main>
  );
}

function Progress({ label, t }: { label: string; t: { done: number; total: number; approved: number; change: number } }) {
  const pct = t.total ? Math.round((t.done / t.total) * 100) : 0;
  return (
    <div className="space-y-1 rounded border border-neutral-200 p-3">
      <div className="flex justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span>{t.done} of {t.total}</span>
      </div>
      <div className="h-2 rounded bg-neutral-100">
        <div className="h-2 rounded bg-green-600" style={{ width: `${pct}%` }} />
      </div>
      <p className="text-xs text-neutral-600">{t.approved} approved, {t.change} need a change</p>
    </div>
  );
}
