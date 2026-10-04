// Engine loader, validator and version registry (BUILD_PLAN 1.1, SPEC 10).
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parse as parseYaml } from "yaml";
import { EngineConfig, type EngineFunction } from "@app/schemas";

export interface LoadedEngine {
  config: EngineConfig;
  dir: string;
  templates: Record<string, string>;
}

export class EngineValidationError extends Error {}

export function enginesRoot(): string {
  let dir = process.cwd();
  for (let i = 0; i < 8; i++) {
    if (existsSync(join(dir, "pnpm-workspace.yaml"))) return join(dir, "engines");
    dir = dirname(dir);
  }
  return resolve("engines");
}

export function loadEngine(fn: EngineFunction, root = enginesRoot()): LoadedEngine {
  const dir = join(root, fn);
  const file = join(dir, "engine.yaml");
  if (!existsSync(file)) throw new EngineValidationError(`No engine at ${file}`);
  const parsed = EngineConfig.safeParse(parseYaml(readFileSync(file, "utf8")));
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new EngineValidationError(`engines/${fn}/engine.yaml is invalid: ${issues}`);
  }
  const config = parsed.data;
  if (config.function !== fn) throw new EngineValidationError(`engines/${fn}/engine.yaml declares function ${config.function}`);

  const templates: Record<string, string> = {};
  for (const ref of [...config.assignment_templates, ...config.outreach_angles]) {
    const p = join(dir, ref.file);
    if (!existsSync(p)) throw new EngineValidationError(`engines/${fn}: missing template ${ref.file}`);
    templates[ref.id] = readFileSync(p, "utf8");
  }
  return { config, dir, templates };
}

/** Counts DRAFT items so reports can show how much founder input is still missing. */
export function draftCount(e: EngineConfig): number {
  const items: { draft?: boolean }[] = [
    ...e.selection_rubric.criteria,
    ...e.selection_rubric.hard_filters,
    ...e.selection_rubric.principles,
    ...e.role_rubric.criteria,
    ...e.role_rubric.principles,
    ...e.signals,
    ...e.company_tiers,
    ...e.problem_playbook.guidance,
    ...e.assignment_templates,
    ...e.stakeholder_map,
    ...e.outreach_angles,
    ...e.critic_rules.rules,
    ...e.cv_rules.allowed_edits,
    ...e.cv_rules.forbidden_edits,
    ...e.cv_rules.selection,
    ...e.cv_rules.format,
    ...e.research_rules,
    e.prefilter,
    e.outreach_timing,
  ];
  return items.filter((x) => x.draft !== false).length;
}

// ---- version registry (engine_versions) and campaign pinning -------------------------------------------------

export interface EngineRegistryDb {
  upsertVersion(row: { function: string; semver: string; status: string; config_json: unknown }): Promise<{ id: string }>;
  latestVersion(fn: string, statuses: string[]): Promise<{ id: string; semver: string; status: string; config_json: unknown } | null>;
}

export async function registerEngine(db: EngineRegistryDb, e: LoadedEngine): Promise<string> {
  const { id } = await db.upsertVersion({
    function: e.config.function,
    semver: e.config.version,
    status: e.config.status,
    config_json: { ...e.config, templates: e.templates },
  });
  return id;
}

/**
 * Picks the engine version a new campaign is pinned to (SPEC 10.3). Production uses released versions only;
 * other environments may fall back to a draft so the pipeline can run before the founder releases content.
 */
export async function pinEngineVersion(
  db: EngineRegistryDb,
  fn: EngineFunction,
  appEnv: string,
): Promise<{ id: string; semver: string; status: string; config: EngineConfig; templates: Record<string, string> }> {
  const statuses = appEnv === "production" ? ["released"] : ["released", "draft"];
  const row = await db.latestVersion(fn, statuses);
  if (!row) throw new EngineValidationError(`No ${statuses.join(" or ")} engine version for ${fn}`);
  const stored = row.config_json as EngineConfig & { templates?: Record<string, string> };
  const config = EngineConfig.parse(stored);
  return { id: row.id, semver: row.semver, status: row.status, config, templates: stored.templates ?? {} };
}

/** Semver ordering for picking the latest version. */
export function compareSemver(a: string, b: string): number {
  const pa = a.split(/[.-]/).map((x) => (/^\d+$/.test(x) ? Number(x) : x));
  const pb = b.split(/[.-]/).map((x) => (/^\d+$/.test(x) ? Number(x) : x));
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return (pa[i] as number) - (pb[i] as number);
  const preA = a.includes("-"), preB = b.includes("-");
  if (preA !== preB) return preA ? -1 : 1;
  return a.localeCompare(b);
}
