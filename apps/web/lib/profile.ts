// Gate 1 profile update checks for POST /api/profile (C3): offered function (PMM, D143), US only (S.4) and the
// engine's own lanes. Pure, so the rules are unit-tested without a session.
import { engineLanes, loadBundledEngine } from "@app/engines";
import { ProfileUpdate } from "@app/schemas";

export type ProfileCheck = { ok: true; data: ProfileUpdate } | { ok: false; status: 400; body: { error: string; issues: string[] } };

export function checkProfileUpdate(body: unknown): ProfileCheck {
  const parsed = ProfileUpdate.safeParse(body);
  if (!parsed.success) return { ok: false, status: 400, body: { error: "Check the highlighted fields.", issues: parsed.error.issues.map((i) => i.path.join(".")) } };
  const lanes = engineLanes(loadBundledEngine(parsed.data.function).config);
  if (parsed.data.preferences.target_lanes.some((l) => !lanes.includes(l))) {
    return { ok: false, status: 400, body: { error: "Pick a focus from the list.", issues: ["preferences.target_lanes"] } };
  }
  return { ok: true, data: parsed.data };
}
