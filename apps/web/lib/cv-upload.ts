// CV upload and parse rules (audit W3, 2026-11-20). Every parse is a paid model run, so it is capped per day; a new CV
// is refused once the search has started, because tailored CVs are fact-locked against the CV in use; and a parse that
// cannot be started is reported, never left on "parsing". The route handlers only call these.
import { CV_PARSES_PER_DAY } from "@app/core";
import type { Db } from "@app/integrations/db";
import { hasActiveSubscription } from "@app/integrations/billing/events";
import { found, must, soft } from "@app/integrations/db";

type Refusal = { status: 402 | 409 | 429; body: { error: string } };

/** Why this user cannot upload or parse a CV right now, or null when they can. */
export async function cvUploadRefusal(db: Db, userId: string, now = new Date()): Promise<Refusal | null> {
  // Onboarding order is sign in, pay, CV (D139): no upload or parse spend before a subscription.
  if (!(await hasActiveSubscription(db, userId, now))) return { status: 402, body: { error: "Start your subscription first." } };
  // The same rule as CV edits (lib/cv-edit.ts): only before the cycle starts shortlisting.
  const open = must(await db.from("campaigns").select("state").eq("user_id", userId).neq("state", "closed").order("created_at", { ascending: false }).limit(1).maybeSingle(), "campaigns read");
  if (open && !["draft", "onboarding"].includes(open.state)) return { status: 409, body: { error: "Your search has started. A new CV applies from your next cycle." } };
  const since = new Date(now.getTime() - 24 * 3_600_000).toISOString();
  const { count, error } = await db.from("events").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("name", "cv.parse_started").gt("created_at", since).lte("created_at", now.toISOString());
  if (error) throw new Error(`cv parse count failed: ${error.message}`);
  if ((count ?? 0) >= CV_PARSES_PER_DAY) return { status: 429, body: { error: `You have reached the limit of ${CV_PARSES_PER_DAY} CV uploads in 24 hours. Try again tomorrow.` } };
  return null;
}

/**
 * Starts the parse of the uploaded file. `start` hands the work to the worker (route handlers never call the model).
 * If the worker cannot be started the status becomes "failed" with a message, so the upload control comes back.
 */
export async function startCvParse(
  db: Db,
  userId: string,
  start: (userId: string, path: string) => Promise<void>,
  now = new Date(),
  log: (e: unknown) => void = (e) => console.error("cv parse: could not start", e instanceof Error ? e.name : "error"),
): Promise<Refusal | { status: 202; body: { status: "parsing" } } | { status: 503; body: { error: string } }> {
  const refusal = await cvUploadRefusal(db, userId, now);
  if (refusal) return refusal;
  const p = found(await db.from("profiles").select("cv_path, cv_status").eq("user_id", userId).single(), "profiles read");
  if (!p?.cv_path || p.cv_status !== "uploaded") return { status: 409, body: { error: "Upload your CV first." } };
  const marked = await db.from("profiles").update({ cv_status: "parsing", cv_error: null }).eq("user_id", userId);
  if (marked.error) throw new Error(`cv status update failed: ${marked.error.message}`);
  try {
    await start(userId, p.cv_path);
  } catch (e) {
    log(e);
    const error = "We could not start reading your CV. Upload it again in a minute.";
    soft(await db.from("profiles").update({ cv_status: "failed", cv_error: error }).eq("user_id", userId), "profiles update");
    return { status: 503, body: { error } };
  }
  // Counted only once the parse has really started. created_at is set from `now` so the 24-hour window is exact.
  const recorded = await db.from("events").insert({ user_id: userId, name: "cv.parse_started", props_json: {}, created_at: now.toISOString() });
  if (recorded.error) throw new Error(`cv parse record failed: ${recorded.error.message}`);
  return { status: 202, body: { status: "parsing" } };
}
