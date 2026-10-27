// Repairs structured outputs that break limits the API does not enforce (D179).
// Anthropic structured outputs drop minLength/maxLength, maxItems and minimum/maximum from the schema sent to the
// model and only mention them in the field description; the original zod schema is checked after the call, so a
// paid answer can fail on one long sentence. https://platform.claude.com/docs/en/build-with-claude/structured-outputs
// ("JSON Schema limitations"). Deterministic repairs only: cut text or a list to its maximum, clamp a number.
// Anything else (missing field, wrong type, too short) is left for one corrective retry in the adapter.
import type { z } from "zod";

export type RepairResult<T> = { ok: true; data: T; repairs: string[] } | { ok: false; issues: string[]; repairs: string[] };

/** Max passes: each pass fixes every repairable issue it sees; nested issues can surface on the next pass. */
const PASSES = 3;

export function repairStructured<S extends z.ZodType>(schema: S, value: unknown): RepairResult<z.infer<S>> {
  let current = structuredClone(value);
  const repairs: string[] = [];
  for (let pass = 0; pass < PASSES; pass++) {
    const parsed = schema.safeParse(current);
    if (parsed.success) return { ok: true, data: parsed.data, repairs };
    let fixed = 0;
    const unfixable: string[] = [];
    for (const issue of parsed.error.issues) {
      const r = repairIssue(current, issue as unknown as Issue);
      if (r) {
        current = r.root;
        repairs.push(r.note);
        fixed++;
      } else unfixable.push(`${issue.path.join(".") || "(root)"}: ${issue.message}`);
    }
    if (unfixable.length || !fixed) return { ok: false, issues: unfixable.length ? unfixable : parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`), repairs };
  }
  const last = schema.safeParse(current);
  return last.success ? { ok: true, data: last.data, repairs } : { ok: false, issues: last.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`), repairs };
}

interface Issue {
  code: string;
  origin?: string;
  maximum?: number | bigint;
  minimum?: number | bigint;
  path: PropertyKey[];
}

function repairIssue(root: unknown, issue: Issue): { root: unknown; note: string } | null {
  const where = issue.path.join(".") || "(root)";
  const target = getAt(root, issue.path);
  if (issue.code === "too_big" && issue.origin === "string" && typeof target === "string" && issue.maximum !== undefined) {
    const max = Number(issue.maximum);
    return { root: setAt(root, issue.path, cutText(target, max)), note: `${where}: text cut from ${target.length} to ${max} characters` };
  }
  if (issue.code === "too_big" && issue.origin === "array" && Array.isArray(target) && issue.maximum !== undefined) {
    const max = Number(issue.maximum);
    return { root: setAt(root, issue.path, target.slice(0, max)), note: `${where}: list cut from ${target.length} to ${max} items` };
  }
  if ((issue.code === "too_big" || issue.code === "too_small") && issue.origin === "number" && typeof target === "number") {
    const bound = Number(issue.code === "too_big" ? issue.maximum : issue.minimum);
    if (!Number.isFinite(bound)) return null;
    return { root: setAt(root, issue.path, bound), note: `${where}: number ${target} clamped to ${bound}` };
  }
  return null;
}

/** Cuts at the last word break that fits, ending with an ellipsis, never longer than max. */
export function cutText(text: string, max: number): string {
  if (text.length <= max) return text;
  if (max <= 1) return text.slice(0, max);
  const room = text.slice(0, max - 1);
  const space = room.lastIndexOf(" ");
  const base = space > max * 0.5 ? room.slice(0, space) : room;
  return `${base.trimEnd()}…`;
}

function getAt(root: unknown, path: PropertyKey[]): unknown {
  let cur = root;
  for (const k of path) {
    if (cur === null || typeof cur !== "object") return undefined;
    cur = (cur as Record<PropertyKey, unknown>)[k];
  }
  return cur;
}

function setAt(root: unknown, path: PropertyKey[], value: unknown): unknown {
  if (!path.length) return value;
  const [k, ...rest] = path;
  const container = (root ?? {}) as Record<PropertyKey, unknown>;
  const copy = Array.isArray(container) ? [...container] : { ...container };
  (copy as Record<PropertyKey, unknown>)[k!] = setAt(container[k!], rest, value);
  return copy;
}
