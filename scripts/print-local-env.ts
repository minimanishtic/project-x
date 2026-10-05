// Prints the LOCAL Supabase variables in this repo's names, for you to paste into .env.local:
//   pnpm env:local
// Only local-stack values (well-known dev defaults). Never staging or production.
// Calls the Supabase CLI binary directly (not through pnpm, whose warnings would mix into the output) and parses
// only the JSON object it prints on stdout.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const bin = join(root, "node_modules", ".bin", "supabase");
if (!existsSync(bin)) throw new Error(`Supabase CLI not found at ${bin}. Run pnpm install first.`);

const stdout = execFileSync(bin, ["status", "-o", "json"], { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });

/** The JSON object: one line that is a whole object, or the block from a line "{" to the next line "}". */
export function extractStatusJson(out: string): Record<string, string> {
  const lines = out.split(/\r?\n/).map((l) => l.trim());
  const single = lines.find((l) => l.startsWith("{") && l.endsWith("}"));
  if (single) return JSON.parse(single) as Record<string, string>;
  const start = lines.findIndex((l) => l === "{");
  const end = lines.findIndex((l, i) => i > start && l === "}");
  if (start < 0 || end < 0) throw new Error("supabase status printed no JSON. Is the local stack running? Try: pnpm exec supabase start");
  return JSON.parse(lines.slice(start, end + 1).join("\n")) as Record<string, string>;
}

const s = extractStatusJson(stdout);
for (const k of ["API_URL", "PUBLISHABLE_KEY", "SECRET_KEY", "DB_URL"]) {
  if (!s[k]) throw new Error(`supabase status has no ${k}`);
}
process.stdout.write(
  [
    "# --- local Supabase (from `supabase status`) ---",
    `NEXT_PUBLIC_SUPABASE_URL=${s.API_URL}`,
    `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${s.PUBLISHABLE_KEY}`,
    `SUPABASE_SECRET_KEY=${s.SECRET_KEY}`,
    `SUPABASE_DB_URL=${s.DB_URL}`,
  ].join("\n") + "\n",
);
