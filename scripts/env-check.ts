// pnpm env:check [--file <path>]: loads an env file (default: .env.local at the repo root) on top of the shell
// environment and prints every variable the server validator knows, as SET or MISSING. Never prints a value.
// It also shows whether apps/web/.env.local and trigger/.env.local exist and point at the same file, because
// `next dev` reads env files only from apps/web and `trigger dev` from the folder it runs in.
import { existsSync, lstatSync, realpathSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { envStatus } from "../packages/core/src/env";

const root = resolve(import.meta.dirname, "..");
const i = process.argv.indexOf("--file");
const file = resolve(root, i > 0 ? process.argv[i + 1]! : ".env.local");

if (existsSync(file)) {
  // Node's built-in loader (no new dependency). Variables already set in the shell are kept.
  process.loadEnvFile(file);
  console.log(`loaded: ${relative(root, file)}`);
} else {
  console.log(`not found: ${relative(root, file)} (checking the shell environment only)`);
}

const rows = envStatus(process.env);
const width = Math.max(...rows.map((r) => r.name.length));
for (const r of rows) {
  const status = r.invalid ? "INVALID" : r.set ? "SET" : "MISSING";
  const notes = [!r.set && r.hasDefault ? "default used" : "", r.requiredDeployed ? "required in staging/production" : ""].filter(Boolean);
  console.log(`${r.name.padEnd(width)}  ${status.padEnd(7)}${notes.length ? `  (${notes.join("; ")})` : ""}`);
}

console.log("\nwhere each part reads env files:");
const target = existsSync(file) ? realpathSync(file) : null;
for (const p of ["apps/web/.env.local", "trigger/.env.local"]) {
  const full = join(root, p);
  if (!existsSync(full)) {
    console.log(`  ${p.padEnd(22)} missing`);
    continue;
  }
  const kind = lstatSync(full).isSymbolicLink() ? "symlink" : "file";
  const same = target !== null && realpathSync(full) === target;
  console.log(`  ${p.padEnd(22)} ${kind}${same ? ", same as the checked file" : ", DIFFERENT from the checked file"}`);
}
const missing = rows.filter((r) => !r.set).length;
const invalid = rows.filter((r) => r.invalid).length;
console.log(`\n${rows.length - missing} set, ${missing} missing, ${invalid} invalid`);
if (invalid) process.exitCode = 1;
