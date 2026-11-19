// Engine loader, validator and version registry (BUILD_PLAN 1.1, SPEC 10).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { parse as parseYaml } from "yaml";
import { EngineConfig, type EngineFunction } from "@app/schemas";
import { BUNDLED_ENGINES } from "./bundled.generated";

export { BUNDLED_ENGINES };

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
  return parseEngine(fn, dir, (rel) => {
    const p = join(dir, rel);
    return existsSync(p) ? readFileSync(p, "utf8") : undefined;
  });
}

/**
 * The engine as bundled into the code (C2, D148): deployed workers cannot read engines/ from disk, so
 * scripts/bundle-engines.ts copies engine.yaml and templates into bundled.generated.ts. A unit test fails when the
 * bundle and engines/ differ; run `pnpm engines:bundle` after editing an engine.
 */
export function loadBundledEngine(fn: EngineFunction): LoadedEngine {
  const files = BUNDLED_ENGINES[fn];
  if (!files) throw new EngineValidationError(`No bundled engine for ${fn}. Run pnpm engines:bundle.`);
  return parseEngine(fn, `bundled:engines/${fn}`, (rel) => files[rel]);
}

/** engine.yaml and templates/*.md of every engine folder, keyed by function then path relative to the folder. */
export function bundleEngines(root = enginesRoot()): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  for (const fn of readdirSync(root).sort()) {
    const dir = join(root, fn);
    if (!statSync(dir).isDirectory() || !existsSync(join(dir, "engine.yaml"))) continue;
    const files: Record<string, string> = { "engine.yaml": readFileSync(join(dir, "engine.yaml"), "utf8") };
    const tdir = join(dir, "templates");
    if (existsSync(tdir)) {
      for (const f of readdirSync(tdir).sort()) if (f.endsWith(".md")) files[relative(dir, join(tdir, f))] = readFileSync(join(tdir, f), "utf8");
    }
    out[fn] = files;
  }
  return out;
}

function parseEngine(fn: EngineFunction, dir: string, read: (rel: string) => string | undefined): LoadedEngine {
  const yamlText = read("engine.yaml");
  if (yamlText === undefined) throw new EngineValidationError(`No engine at ${join(dir, "engine.yaml")}`);
  const parsed = EngineConfig.safeParse(parseYaml(yamlText));
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new EngineValidationError(`engines/${fn}/engine.yaml is invalid: ${issues}`);
  }
  const config = parsed.data;
  if (config.function !== fn) throw new EngineValidationError(`engines/${fn}/engine.yaml declares function ${config.function}`);

  const templates: Record<string, string> = {};
  for (const ref of [...config.assignment_templates, ...config.outreach_angles, ...(config.linkedin_outreach ? [config.linkedin_outreach.template] : [])]) {
    const text = read(ref.file);
    if (text === undefined) throw new EngineValidationError(`engines/${fn}: missing template ${ref.file}`);
    templates[ref.id] = text;
  }
  return { config, dir, templates };
}

/**
 * The target lanes an engine knows (C3): every lane named by its stakeholder map or assignment templates, in first-seen
 * order. Onboarding offers these, and /api/profile accepts only these.
 */
export function engineLanes(e: EngineConfig): string[] {
  return [...new Set([...e.stakeholder_map, ...e.assignment_templates].flatMap((x) => x.lanes))];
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
    ...(e.linkedin_outreach ? [e.linkedin_outreach, e.linkedin_outreach.template, ...e.linkedin_outreach.rules] : []),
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
