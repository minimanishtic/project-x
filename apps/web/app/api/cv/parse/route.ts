// POST /api/cv/parse: starts the parse-cv step for the uploaded file (worker; route handlers never call the LLM).
// The rules (subscription, not during a cycle, daily cap, a failed start) are in lib/cv-upload.ts (audit W3).
import { json, withUser } from "@/lib/api";
import { startCvParse } from "@/lib/cv-upload";
import { reportError } from "@/lib/report";
import { runner } from "@/lib/runner";

export async function POST() {
  return withUser(async (user, db) => json(await startCvParse(db, user.id, (userId, path) => runner.parseCv(userId, path), new Date(), (e) => reportError("cv.parse", e))));
}
