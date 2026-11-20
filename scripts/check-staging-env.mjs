// Checks .env.staging.local without printing any secret. Run from the repo root:
//   pnpm staging:check
import { readFileSync, readdirSync } from "node:fs";
import { parseEnv } from "node:util";
import { createRequire } from "node:module";

const file = process.argv[2] ?? ".env.staging.local";
const env = parseEnv(readFileSync(file, "utf8"));
const want = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY", "SUPABASE_DB_URL"];
const mask = (k, v) => (k.includes("KEY") ? (v.match(/^sb_(publishable|secret)_/)?.[0] ?? "") + "..." : v.replace(/:\/\/.*@/, "://***@"));
let ok = true;
const line = (good, msg) => { if (!good) ok = false; console.log(`${good ? "OK  " : "FAIL"} ${msg}`); };

console.log("1. Format");
for (const k of want) {
  const v = env[k] ?? "";
  line(v.length > 0 && !/[\s"']/.test(v), `${k.padEnd(38)} len=${String(v.length).padEnd(4)} ${v ? mask(k, v) : "(empty)"}`);
}
line(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.startsWith("sb_publishable_"), "publishable key starts with sb_publishable_");
line(env.SUPABASE_SECRET_KEY?.startsWith("sb_secret_"), "secret key starts with sb_secret_");
line(!(env.SUPABASE_DB_URL ?? "").includes("[YOUR-PASSWORD]"), "password placeholder replaced");
line(/pooler\.supabase\.com:5432\//.test(env.SUPABASE_DB_URL ?? ""), "database link uses the session pooler (port 5432)");

console.log("\n2. Do the values work?");
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const get = async (path, key) => {
  try { const r = await fetch(url + path, { headers: { apikey: key } }); return { status: r.status, body: await r.text() }; }
  catch (e) { return { status: 0, body: String(e.message) }; }
};
// https://supabase.com/docs/guides/api/api-keys
const pub = await get("/auth/v1/settings", env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
line(pub.status === 200, `publishable key accepted (HTTP ${pub.status})`);
const pubBlocked = await get("/rest/v1/app_settings?select=key", env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
line(pubBlocked.status === 401 || pubBlocked.status === 403, `publishable key cannot read a server-only table (HTTP ${pubBlocked.status})`);
const sec = await get("/rest/v1/app_settings?select=key", env.SUPABASE_SECRET_KEY);
let rows = -1; try { rows = JSON.parse(sec.body).length; } catch { /* not JSON: rows stays -1 */ }
line(sec.status === 200 && rows === 2, `secret key reads server tables (HTTP ${sec.status}, ${rows} settings rows, expect 2)`);

const require = createRequire(process.cwd() + "/package.json");
const pg = require("pg");
const db = new pg.Client({ connectionString: env.SUPABASE_DB_URL, ssl: { rejectUnauthorized: false }, connectionTimeoutMillis: 15000 });
try {
  await db.connect();
  const r = await db.query("select count(*)::int as n from supabase_migrations.schema_migrations");
  // The expected number is the number of files in supabase/migrations, so this check cannot go stale.
  const expected = readdirSync(new URL("../supabase/migrations", import.meta.url)).filter((f) => f.endsWith(".sql")).length;
  line(r.rows[0].n === expected, `database password works (${r.rows[0].n} migrations recorded, the repository has ${expected})`);
} catch (e) {
  line(false, `database connection failed: ${String(e.message).replace(/:\/\/.*@/, "://***@")}`);
} finally { await db.end().catch(() => {}); }

console.log(ok ? "\nAll good." : "\nSomething needs fixing (see FAIL lines).");
