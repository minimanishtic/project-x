// Parsed CV corrections at onboarding (BUILD_PLAN 3.1). Ids are kept; facts are recomputed, because the fact-lock
// compares tailored CVs against these facts. Only before the cycle starts shortlisting.
import { withFacts } from "@app/core";
import type { Db } from "@app/integrations/db";
import { CanonicalCv } from "@app/schemas";
import { found, must, soft } from "@app/integrations/db";

export interface CvEdit {
  headline: string | null;
  bullets: { id: string; text: string; remove?: boolean }[];
}

export async function editParsedCv(db: Db, userId: string, edit: CvEdit) {
  const open = must(await db.from("campaigns").select("state").eq("user_id", userId).neq("state", "closed").maybeSingle(), "campaigns read");
  if (open && !["draft", "onboarding"].includes(open.state)) return { status: 409 as const, body: { error: "Your search has started. CV changes apply from your next cycle." } };
  const p = found(await db.from("profiles").select("cv_json").eq("user_id", userId).single(), "profiles read");
  const parsed = CanonicalCv.safeParse(p?.cv_json);
  if (!parsed.success) return { status: 409 as const, body: { error: "Upload your CV first." } };
  const byId = new Map(edit.bullets.map((b) => [b.id, b]));
  const cv = parsed.data;
  const next = {
    ...cv,
    headline: edit.headline?.trim() || cv.headline,
    roles: cv.roles.map((r) => ({
      ...r,
      bullets: r.bullets
        .filter((b) => !byId.get(b.id)?.remove)
        .map((b) => {
          const t = byId.get(b.id)?.text?.trim();
          return t ? { ...b, text: t.slice(0, 600) } : b;
        }),
    })),
  };
  if (next.roles.every((r) => r.bullets.length === 0)) return { status: 400 as const, body: { error: "Keep at least one bullet." } };
  const final = withFacts(next);
  must(await db.from("profiles").update({ cv_json: final as never }).eq("user_id", userId), "profiles update");
  soft(await db.from("events").insert({ user_id: userId, name: "cv.edited", props_json: { changed: edit.bullets.length } }), "events insert");
  return { status: 200 as const, body: { ok: true as const } };
}
