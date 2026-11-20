// CV parsing step (SPEC 4.1 stage 0): runs in a worker because it calls the LLM (CLAUDE.md: route handlers never do).
import { A1ProfileParser, runAgent, toCanonicalCv, type LlmClient } from "@app/agents";
import { CvIngestError, DOCX_MIME, PDF_MIME, extractCvText } from "@app/docs";
import { loadBundledEngine } from "@app/engines";
import type { Db } from "@app/integrations/db";
import { LAUNCH_FUNCTION, type EngineFunction } from "@app/schemas";
import { found, must } from "@app/integrations/db";

export type ParseCvResult = { ok: true; roles: number } | { ok: false; error: string };

export async function parseCv(deps: { db: Db; llm: LlmClient }, userId: string, path: string): Promise<ParseCvResult> {
  const { data: file, error } = await deps.db.storage.from("cvs").download(path);
  if (error || !file) return fail(deps.db, userId, "We could not find your upload. Try again.");
  const mime = path.toLowerCase().endsWith(".docx") ? DOCX_MIME : PDF_MIME;
  let text: string;
  try {
    text = (await extractCvText(new Uint8Array(await file.arrayBuffer()), mime)).text;
  } catch (e) {
    return fail(deps.db, userId, e instanceof CvIngestError ? e.message : "We could not read this file.");
  }
  const p = found(await deps.db.from("profiles").select("function").eq("user_id", userId).single(), "profiles read");
  try {
    // The bundled copy (D148): a deployed worker has no engines/ folder on disk (D178). A unit test keeps it equal to engines/.
    const engine = loadBundledEngine((p?.function ?? LAUNCH_FUNCTION) as EngineFunction).config;
    const r = await runAgent(A1ProfileParser, { cvText: text }, { llm: deps.llm, engine, call: { userId, campaignId: null, step: "cv_parse" } });
    const cv = toCanonicalCv(r.output);
    must(await deps.db.from("profiles").update({ cv_json: cv as never, seniority: cv.seniority, cv_status: "parsed", cv_error: null }).eq("user_id", userId), "profiles update");
    must(await deps.db.from("agent_runs").insert({ user_id: userId, agent: "A1", prompt_version: r.promptVersion, input_hash: r.inputHash, output_json: cv as never, cost_usd: r.costUsd }), "agent_runs insert");
    return { ok: true, roles: cv.roles.length };
  } catch (e) {
    return fail(deps.db, userId, "We could not read your CV reliably. A person will check it, or upload a cleaner file.", e);
  }
}

async function fail(db: Db, userId: string, message: string, cause?: unknown): Promise<ParseCvResult> {
  must(await db.from("profiles").update({ cv_status: "failed", cv_error: message }).eq("user_id", userId), "profiles update");
  if (cause) must(await db.from("audit_log").insert({ subject_user_id: userId, action: "cv.parse_failed", entity: "profiles", entity_id: userId, after_json: { error: String(cause) } as never }), "audit_log insert");
  return { ok: false, error: message };
}
