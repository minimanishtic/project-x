import { createClient } from "@supabase/supabase-js";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadBundledEngine, type LoadedEngine } from "@app/engines";
import type { Database } from "@app/schemas";
import { connect, createUser, localKeys } from "../../../supabase/tests/helpers";
import { loadReviews, reviewItems, setReview } from "../lib/engine-review";

let pgc: pg.Client;
let db: ReturnType<typeof createClient<Database>>;
let admin: string;
// The test writes one real item key. Any verdict already saved on it (the founder's local review) is put back afterwards.
const KEY = "signal:funding_round";
let saved: Record<string, unknown> | undefined;

beforeAll(async () => {
  pgc = await connect();
  const k = localKeys();
  db = createClient<Database>(k.apiUrl, k.secretKey, { auth: { persistSession: false } });
  admin = await createUser(pgc, "eng-review");
  saved = (await pgc.query(`select * from engine_reviews where function='pmm' and item_key=$1`, [KEY])).rows[0];
});
afterAll(async () => {
  await pgc.query(`delete from engine_reviews where reviewed_by=$1`, [admin]);
  if (saved) {
    const cols = Object.keys(saved);
    await pgc.query(
      `insert into engine_reviews (${cols.join(", ")}) values (${cols.map((_, i) => `$${i + 1}`).join(", ")}) on conflict (function, item_key) do update set ${cols.filter((c) => c !== "id").map((c) => `${c} = excluded.${c}`).join(", ")}`,
      cols.map((c) => saved![c]),
    );
  }
  await pgc.query(`delete from audit_log where actor_id=$1`, [admin]);
  await pgc.query(`delete from auth.users where id=$1`, [admin]);
  await pgc.end();
});

describe("engine review checklist (D149)", () => {
  it("lists every item the release check covers, reviewed or not, with unique keys", () => {
    const e = loadBundledEngine("pmm");
    const items = reviewItems(e);
    const c = e.config;
    const covered = [...c.selection_rubric.criteria, ...c.signals, ...c.stakeholder_map, ...c.outreach_angles, ...c.critic_rules.rules];
    expect(items.filter((x) => x.blocking)).toHaveLength(covered.length);
    expect(items.filter((x) => x.blocking && x.draft)).toHaveLength(covered.filter((x) => x.draft).length);
    expect(new Set(items.map((x) => x.key)).size).toBe(items.length);
    expect(items.some((x) => x.key === "open:follow_up_spacing")).toBe(true);
    expect(items.some((x) => x.key === "competency:enablement")).toBe(true);
  });

  it("saves a verdict, needs a note for a change, and refuses unknown items and engines", async () => {
    const e = loadBundledEngine("pmm");
    const key = KEY;
    expect(await setReview(db, admin, "product", key, "approved", "")).toEqual({ error: "The product engine is not under review (D143)." });
    expect(await setReview(db, admin, "pmm", "signal:nope", "approved", "", e)).toEqual({ error: "That item is no longer in the engine. Reload the page." });
    expect(await setReview(db, admin, "pmm", key, "needs_change", "  ", e)).toEqual({ error: "Add a note saying what should change." });
    expect(await setReview(db, admin, "pmm", key, "approved", "", e)).toEqual({ ok: true });
    expect(await setReview(db, admin, "pmm", key, "needs_change", "Use 6 months", e)).toEqual({ ok: true });
    const r = (await loadReviews(db, "pmm")).get(key);
    expect(r).toMatchObject({ status: "needs_change", note: "Use 6 months", engine_version: e.config.version });
    expect(r?.content_hash).toBe(reviewItems(e).find((x) => x.key === key)?.hash);
    const audit = await pgc.query(`select count(*)::int as n from audit_log where actor_id=$1 and action='engine.review'`, [admin]);
    expect(audit.rows[0].n).toBe(2);
  });

  it("gives an edited item a new hash, so the page shows it as changed since review", () => {
    const e = loadBundledEngine("pmm");
    const edited: LoadedEngine = { ...e, config: { ...e.config, signals: e.config.signals.map((s) => (s.type === "funding_round" ? { ...s, window_days: 180 } : s)) } };
    const h = (x: LoadedEngine) => reviewItems(x).find((i) => i.key === "signal:funding_round")?.hash;
    expect(h(edited)).not.toBe(h(e));
  });
});
