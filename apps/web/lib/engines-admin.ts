// Engine release (C2, D148). Production pins released engine versions only (packages/engines pinEngineVersion), and a
// release is the founder's yes (BUILD_PLAN V9). Reads the bundled engine: the deployed web app has no engines/ folder.
import { isDeepStrictEqual } from "node:util";
import { RELEASABLE_FUNCTIONS } from "@app/core/config";
import { loadBundledEngine, type LoadedEngine } from "@app/engines";
import type { Db } from "@app/integrations/db";
import { EngineConfig, type EngineFunction } from "@app/schemas";
import { must } from "@app/integrations/db";

export type ReleaseResult = { ok: true; semver: string; id: string } | { error: string };

/** Releases the bundled version of an engine on the releasable list (D143). */
export async function adminReleaseEngine(db: Db, adminId: string, fn: string, confirmSemver: string, now = new Date()): Promise<ReleaseResult> {
  if (!(RELEASABLE_FUNCTIONS as readonly string[]).includes(fn)) return { error: `The ${fn} engine cannot be released (D143).` };
  return releaseEngineVersion(db, adminId, loadBundledEngine(fn as EngineFunction), confirmSemver, now);
}

/**
 * Marks one engine version as released. It must pass the released-engine schema first (the same check production runs
 * when it pins), so a release can never leave production with a version it cannot load. A released version is never
 * changed: an edit means a new version.
 */
export async function releaseEngineVersion(db: Db, adminId: string, e: LoadedEngine, confirmSemver: string, now = new Date()): Promise<ReleaseResult> {
  const fn = e.config.function;
  const semver = e.config.version;
  if (confirmSemver.trim() !== semver) return { error: `Type ${semver} to confirm the release.` };
  const config_json = { ...e.config, status: "released" as const, templates: e.templates };
  const valid = EngineConfig.safeParse(config_json);
  if (!valid.success) return { error: `${fn} ${semver} cannot be released: ${valid.error.issues.map((i) => i.message).join("; ")}.` };
  const { data: existing, error: readErr } = await db.from("engine_versions").select("id, status, config_json").eq("function", fn).eq("semver", semver).maybeSingle();
  if (readErr) throw new Error(`read engine_versions: ${readErr.message}`);
  if (existing && existing.status !== "draft") {
    // jsonb does not keep key order, so compare structurally.
    const same = isDeepStrictEqual(existing.config_json, JSON.parse(JSON.stringify(config_json)));
    return { error: same ? `${fn} ${semver} is already ${existing.status}.` : `${fn} ${semver} is already ${existing.status} with different content. Bump the version in engine.yaml, run pnpm engines:bundle and deploy.` };
  }
  const { data, error } = await db
    .from("engine_versions")
    .upsert({ function: fn, semver, status: "released", config_json: config_json as never, released_at: now.toISOString() }, { onConflict: "function,semver" })
    .select("id")
    .single();
  if (error || !data) throw new Error(`release engine: ${error?.message ?? "no row"}`);
  must(await db.from("audit_log").insert({ actor_id: adminId, action: "engine.released", entity: "engine_versions", entity_id: data.id, after_json: { function: fn, semver } }), "audit_log insert");
  return { ok: true, semver, id: data.id };
}
