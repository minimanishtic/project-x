import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

export type FixtureMode = "record" | "replay" | "off";

export interface FixtureRecord<T = unknown> {
  vendor: string;
  operation: string;
  requestHash: string;
  recordedAt: string;
  result: T;
  units: number;
  costUsd: number;
}

export class FixtureMissingError extends Error {
  constructor(public readonly path: string) {
    super(`No recorded fixture at ${path}. Record one with FIXTURE_MODE=record and a live key.`);
    this.name = "FixtureMissingError";
  }
}

/** Canonical JSON: object keys sorted recursively, so equal requests hash equally. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}
function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.keys(v as Record<string, unknown>)
        .sort()
        .map((k) => [k, sortKeys((v as Record<string, unknown>)[k])]),
    );
  }
  return v;
}

export function requestHash(request: unknown): string {
  return createHash("sha256").update(canonicalJson(request)).digest("hex").slice(0, 32);
}

export function defaultFixtureDir(): string {
  return process.env.FIXTURE_DIR ? resolve(process.env.FIXTURE_DIR) : resolve(findRepoRoot(), "fixtures");
}

function findRepoRoot(): string {
  // Walks up from cwd to the folder holding pnpm-workspace.yaml.
  let dir = process.cwd();
  for (let i = 0; i < 8; i++) {
    if (existsSync(join(dir, "pnpm-workspace.yaml"))) return dir;
    dir = dirname(dir);
  }
  return process.cwd();
}

export class FixtureStore {
  constructor(private readonly dir: string = defaultFixtureDir()) {}

  pathFor(vendor: string, operation: string, hash: string): string {
    return join(this.dir, vendor, operation, `${hash}.json`);
  }

  async read<T>(vendor: string, operation: string, hash: string): Promise<FixtureRecord<T>> {
    const p = this.pathFor(vendor, operation, hash);
    try {
      return JSON.parse(await readFile(p, "utf8")) as FixtureRecord<T>;
    } catch (e) {
      if ((e as { code?: string }).code === "ENOENT") throw new FixtureMissingError(p);
      throw e;
    }
  }

  async write<T>(record: FixtureRecord<T>): Promise<string> {
    const p = this.pathFor(record.vendor, record.operation, record.requestHash);
    await mkdir(dirname(p), { recursive: true });
    await writeFile(p, JSON.stringify(record, null, 2) + "\n", "utf8");
    return p;
  }
}
