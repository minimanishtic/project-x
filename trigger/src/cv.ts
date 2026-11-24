// CV parsing step (SPEC 4.1 stage 0): runs in a worker because it calls the LLM (CLAUDE.md: route handlers never do).
// What the user is told depends on whose problem it is (FB4, D245): a file we cannot open is theirs to replace and the
// message says with what; a reading that fails is ours, says so, and alerts the team. When only some lines cannot be
// matched to the file, the CV is kept without them and the user is shown which.
import { A1ProfileParser, AgentNeedsHumanError, runAgent, toCanonicalCv, type LlmClient } from "@app/agents";
import { CvIngestError, DOCX_MIME, PDF_MIME, extractCvText } from "@app/docs";
import { loadBundledEngine } from "@app/engines";
import type { Db } from "@app/integrations/db";
import type { OpsAlerter } from "@app/integrations/ops";
import { LAUNCH_FUNCTION, type EngineFunction } from "@app/schemas";
import { found, must } from "@app/integrations/db";

export type ParseCvResult = { ok: true; roles: number } | { ok: false; error: string };

/** Shown when the reading itself failed. The file reached us and is stored; nothing here is the user's doing. */
export const CV_READING_FAILED = "We could not read your CV. The fault is on our side, not in your file. Upload it again, or try it as a Word (.docx) file.";

/**
 * What the user reads above their CV when parts were left out (stored in profiles.cv_error with cv_status "parsed";
 * the column holds whatever the reading step has to tell the user). Each note names one part, in the reader's words.
 */
export function leftOutMessage(notes: string[]): string {
  const shown = notes.slice(0, 5);
  const more = notes.length - shown.length;
  const count = notes.length === 1 ? "one part" : `${notes.length} parts`;
  const list = `${shown.join("; ")}${more > 0 ? `; and ${more} more` : ""}`;
  // A list that ends in a quoted sentence already has its full stop.
  return `We left out ${count} of your CV because we could not match ${notes.length === 1 ? "it" : "them"} word for word to your file. Left out: ${list}${/[.!?]"$/.test(list) ? "" : "."} Everything else is below.`;
}

export async function parseCv(deps: { db: Db; llm: LlmClient; ops?: OpsAlerter }, userId: string, path: string): Promise<ParseCvResult> {
  const { data: file, error } = await deps.db.storage.from("cvs").download(path);
  if (error || !file) return fail(deps, userId, "We could not find your upload. Try again.");
  const mime = path.toLowerCase().endsWith(".docx") ? DOCX_MIME : PDF_MIME;
  let text: string;
  try {
    text = (await extractCvText(new Uint8Array(await file.arrayBuffer()), mime)).text;
  } catch (e) {
    return fail(deps, userId, e instanceof CvIngestError ? e.message : "We could not read this file.");
  }
  const p = found(await deps.db.from("profiles").select("function").eq("user_id", userId).single(), "profiles read");
  try {
    // The bundled copy (D148): a deployed worker has no engines/ folder on disk (D178). A unit test keeps it equal to engines/.
    const engine = loadBundledEngine((p?.function ?? LAUNCH_FUNCTION) as EngineFunction).config;
    const r = await runAgent(A1ProfileParser, { cvText: text }, { llm: deps.llm, engine, call: { userId, campaignId: null, step: "cv_parse" } });
    const cv = toCanonicalCv(r.output);
    const leftOut = r.repaired ?? [];
    must(await deps.db.from("profiles").update({ cv_json: cv as never, seniority: cv.seniority, cv_status: "parsed", cv_error: leftOut.length ? leftOutMessage(leftOut) : null }).eq("user_id", userId), "profiles update");
    must(await deps.db.from("agent_runs").insert({ user_id: userId, agent: "A1", prompt_version: r.promptVersion, input_hash: r.inputHash, output_json: cv as never, cost_usd: r.costUsd }), "agent_runs insert");
    if (leftOut.length) {
      must(await deps.db.from("audit_log").insert({ subject_user_id: userId, action: "cv.parse_repaired", entity: "profiles", entity_id: userId, after_json: { left_out: leftOut } as never }), "audit_log insert");
      // The alert names the user and the count. Text from the CV stays in our own database.
      await deps.ops?.send({ level: "info", kind: "cv_parse_repaired", title: "A CV was read with parts left out", details: { userId, leftOut: leftOut.length } });
    }
    return { ok: true, roles: cv.roles.length };
  } catch (e) {
    return fail(deps, userId, CV_READING_FAILED, e);
  }
}

/** `cause` set: the reading failed on our side, so it is recorded and the team is alerted. Not set: the file is the user's to replace. */
async function fail(deps: { db: Db; ops?: OpsAlerter }, userId: string, message: string, cause?: unknown): Promise<ParseCvResult> {
  must(await deps.db.from("profiles").update({ cv_status: "failed", cv_error: message }).eq("user_id", userId), "profiles update");
  if (cause) {
    must(await deps.db.from("audit_log").insert({ subject_user_id: userId, action: "cv.parse_failed", entity: "profiles", entity_id: userId, after_json: { error: String(cause) } as never }), "audit_log insert");
    const checks = cause instanceof AgentNeedsHumanError;
    await deps.ops?.send({ level: "warning", kind: "cv_parse_failed", title: "A CV could not be read", details: { userId, reason: checks ? "checks" : "error", ...(checks ? { failedChecks: cause.reasons.length } : {}) } });
  }
  return { ok: false, error: message };
}

/**
 * The worker's run for this file ended in an error after its retries (Trigger.dev onFailure): a crash, a timeout, a
 * database error. Without this the profile would stay on "parsing" and the page would say "reading" for ever. Does
 * nothing when the user has since uploaded another file or the reading is no longer marked as running.
 */
export async function cvReadingCrashed(deps: { db: Db; ops?: OpsAlerter }, userId: string, path: string, error: unknown): Promise<void> {
  const stuck = must(await deps.db.from("profiles").update({ cv_status: "failed", cv_error: CV_READING_FAILED }).eq("user_id", userId).eq("cv_path", path).eq("cv_status", "parsing").select("user_id"), "profiles update");
  if (!stuck?.length) return;
  must(await deps.db.from("audit_log").insert({ subject_user_id: userId, action: "cv.parse_failed", entity: "profiles", entity_id: userId, after_json: { error: String(error).slice(0, 500) } as never }), "audit_log insert");
  await deps.ops?.send({ level: "warning", kind: "cv_parse_failed", title: "A CV could not be read", details: { userId, reason: "crash" } });
}
