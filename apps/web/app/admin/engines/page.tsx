// Engine versions and release (C2, D148). The bundled engine is what this deploy ships; production pins released only.
import Link from "next/link";
import { RELEASABLE_FUNCTIONS } from "@app/core/config";
import { BUNDLED_ENGINES, draftCount, loadBundledEngine } from "@app/engines";
import type { EngineFunction } from "@app/schemas";
import { adminDb } from "@/lib/admin-db";
import { requireAdmin } from "@/lib/auth";
import { ActionForm } from "../action-form";
import { releaseEngineAction } from "../actions";
import { must } from "@app/integrations/db";

export const dynamic = "force-dynamic";

export default async function AdminEngines() {
  await requireAdmin();
  const db = adminDb();
  const rows = must(await db.from("engine_versions").select("function, semver, status, released_at, created_at").order("created_at", { ascending: false }), "engine_versions read");
  const engines = Object.keys(BUNDLED_ENGINES).map((fn) => loadBundledEngine(fn as EngineFunction));
  return (
    <main className="space-y-6">
      <h1 className="text-2xl font-semibold">Engines</h1>
      <p className="text-sm"><Link href="/admin/engines/review" className="underline">Review the PMM engine's draft items</Link></p>
      <p className="text-sm text-neutral-700">Production starts new cycles on the latest released version only. Releasing is your yes after reviewing a live run (V9). A released version never changes: to change it, bump the version in engine.yaml, run pnpm engines:bundle and deploy.</p>
      {engines.map((e) => {
        const fn = e.config.function;
        const versions = (rows ?? []).filter((r) => r.function === fn);
        const releasable = (RELEASABLE_FUNCTIONS as readonly string[]).includes(fn);
        const released = versions.some((v) => v.semver === e.config.version && v.status === "released");
        return (
          <section key={fn} className="space-y-2 rounded border border-neutral-200 p-3">
            <h2 className="font-semibold">{fn} <span className="text-sm font-normal text-neutral-600">in this deploy: {e.config.version} ({e.config.status} in engine.yaml, {draftCount(e.config)} draft items)</span></h2>
            <ul className="text-sm">
              {versions.length === 0 && <li className="text-neutral-600">No versions registered in this database yet.</li>}
              {versions.map((v) => <li key={v.semver}>{v.semver}: {v.status}{v.released_at ? `, released ${v.released_at.slice(0, 10)}` : ""}</li>)}
            </ul>
            {releasable && !released && (
              <ActionForm action={releaseEngineAction} submit={`Release ${fn} ${e.config.version}`} hidden={{ function: fn }}>
                <input name="confirm" placeholder={`Type ${e.config.version} to confirm`} className="rounded border border-neutral-300 p-1 text-sm" />
              </ActionForm>
            )}
            {!releasable && <p className="text-xs text-neutral-600">Not releasable (D143).</p>}
          </section>
        );
      })}
    </main>
  );
}
