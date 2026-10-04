// Prints the LOCAL Supabase variables in this repo's names, for you to paste into .env.local:
//   pnpm env:local >> .env.local
// Only local-stack values (well-known dev defaults). Never staging or production.
import { execFileSync } from "node:child_process";

const out = execFileSync("pnpm", ["exec", "supabase", "status", "-o", "json"], { encoding: "utf8" });
const s = JSON.parse(out.slice(out.indexOf("{"))) as Record<string, string>;
const lines = [
  "# --- local Supabase (from `supabase status`) ---",
  `NEXT_PUBLIC_SUPABASE_URL=${s.API_URL}`,
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${s.PUBLISHABLE_KEY}`,
  `SUPABASE_SECRET_KEY=${s.SECRET_KEY}`,
  `SUPABASE_DB_URL=${s.DB_URL}`,
];
process.stdout.write(lines.join("\n") + "\n");
