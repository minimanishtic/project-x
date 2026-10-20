import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadBundledEngine, pinEngineVersion, registerEngine, type LoadedEngine } from "@app/engines";
import type { Database } from "@app/schemas";
import { engineRegistry } from "../../../trigger/src/workflow";
import { connect, createUser, localKeys } from "../../../supabase/tests/helpers";
import { adminReleaseEngine, releaseEngineVersion } from "../lib/engines-admin";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let admin: string;
const tag = Date.now().toString(36);
const semver = `0.0.1-test.${tag}`;

/** The PMM engine with every item marked reviewed (draft: false) under a test-only version. */
function reviewedEngine(): LoadedEngine {
  const e = loadBundledEngine("pmm");
  const undraft = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(undraft) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === "draft" ? false : undraft(x)])) : v;
  return { ...e, config: { ...(undraft(e.config) as LoadedEngine["config"]), version: semver } };
}

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  admin = await createUser(pgc, "eng-admin");
});
afterAll(async () => {
  await pgc.query(`delete from engine_versions where function='pmm' and semver=$1`, [semver]);
  await pgc.query(`delete from auth.users where id=$1`, [admin]);
  await pgc.end();
});

describe("engine release (C2, D148)", () => {
  it("refuses engines that are not releasable and a wrong confirmation", async () => {
    expect(await adminReleaseEngine(db, admin, "product", "0.1.0")).toEqual({ error: "The product engine cannot be released (D143)." });
    const v = loadBundledEngine("pmm").config.version;
    expect(await adminReleaseEngine(db, admin, "pmm", "0.0.1")).toEqual({ error: `Type ${v} to confirm the release.` });
  });

  it("refuses a version that still has DRAFT items and writes nothing (Q49)", async () => {
    // A test-only copy with one item still draft: the real PMM version is never touched by this test.
    const e = reviewedEngine();
    const drafty: LoadedEngine = { ...e, config: { ...e.config, signals: e.config.signals.map((x, i) => (i === 0 ? { ...x, draft: true } : x)) } };
    const r = await releaseEngineVersion(db, admin, drafty, semver);
    expect(r).toEqual({ error: `pmm ${semver} cannot be released: released engine still has 1 DRAFT items.` });
    expect((await pgc.query(`select 1 from engine_versions where function='pmm' and semver=$1`, [semver])).rowCount).toBe(0);
  });

  it("releases a reviewed version, audits it, and production pins it", async () => {
    const start = new Date(Date.now() - 1000).toISOString();
    const r = await releaseEngineVersion(db, admin, reviewedEngine(), semver);
    expect(r).toMatchObject({ ok: true, semver });
    const row = (await pgc.query(`select status, released_at, config_json->>'status' as cfg from engine_versions where function='pmm' and semver=$1`, [semver])).rows[0];
    expect(row).toMatchObject({ status: "released", cfg: "released" });
    expect(row.released_at).not.toBeNull();
    expect((await pgc.query(`select 1 from audit_log where action='engine.released' and entity_id=$1 and created_at >= $2`, [(r as { id: string }).id, start])).rowCount).toBe(1);
    const pinned = await pinEngineVersion(engineRegistry(db as never), "pmm", "production");
    expect(pinned).toMatchObject({ semver, status: "released" });
    expect(Object.keys(pinned.templates).length).toBeGreaterThan(0);
  });

  it("never turns a released version back into a draft, and refuses a second release", async () => {
    const e = reviewedEngine();
    await registerEngine(engineRegistry(db as never), { ...e, config: { ...e.config, status: "draft" } });
    expect((await pgc.query(`select status from engine_versions where function='pmm' and semver=$1`, [semver])).rows[0].status).toBe("released");
    expect(await releaseEngineVersion(db, admin, e, semver)).toEqual({ error: `pmm ${semver} is already released.` });
  });
});
