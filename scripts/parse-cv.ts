// Parse one CV with A1 and write 01-cv-parsed.md for review. Exactly one Claude call: the agent's retry is turned
// off and its checks are run afterwards and reported instead (so a failed check never triggers a second paid call).
//   FIXTURE_MODE=record pnpm parse-cv --cv "<pdf|docx>"
// Output: evals/reports/cv-parse-<timestamp>/ (git-ignored).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { A1ProfileParser, runAgent, toCanonicalCv, withFacts } from "@app/agents";
import { serverEnv } from "@app/core/env";
import { DOCX_MIME, PDF_MIME, extractCvText } from "@app/docs";
import { loadEngine } from "@app/engines";
import { evalLlm } from "../evals/src/llm";
import { cvMarkdown, MeteredLlm } from "../evals/src/live";

async function main() {
  const env = serverEnv();
  const i = process.argv.indexOf("--cv");
  const cvPath = i > 0 ? process.argv[i + 1] : undefined;
  if (!cvPath) throw new Error('usage: pnpm parse-cv --cv "<pdf|docx>"');
  if (!env.ANTHROPIC_API_KEY) throw new Error("NEEDS-KEY: ANTHROPIC_API_KEY");
  if (env.FIXTURE_MODE === "replay") throw new Error("Run with FIXTURE_MODE=record for a live parse.");
  const text = await extractCvText(new Uint8Array(readFileSync(cvPath)), extname(cvPath).toLowerCase() === ".docx" ? DOCX_MIME : PDF_MIME);
  const llm = new MeteredLlm(evalLlm(env, "live").llm);
  const engine = loadEngine("product").config;
  const input = { cvText: text.text };
  const r = await runAgent({ ...A1ProfileParser, check: undefined }, input, { llm, engine, call: { userId: null, campaignId: null, step: "parse-cv" } });
  const problems = A1ProfileParser.check?.(input, r.output, engine) ?? [];
  const cv = withFacts(toCanonicalCv(r.output));
  const now = new Date();
  const dir = join(process.cwd(), "evals", "reports", `cv-parse-${now.toISOString().slice(0, 16).replace(/[:T]/g, "-")}`);
  mkdirSync(dir, { recursive: true });
  const md = `${cvMarkdown(cv)}\n\n---\nSource file: ${cvPath}\nModel: ${r.model} | Claude calls: 1 | Cost: $${llm.total().toFixed(4)}\nVerification against the CV text: ${problems.length ? `${problems.length} problem(s)\n- ${problems.join("\n- ")}` : "passed"}\n`;
  writeFileSync(join(dir, "01-cv-parsed.md"), md);
  writeFileSync(join(dir, "cv.json"), JSON.stringify(cv, null, 2));
  console.log(`parsed: ${dir}/01-cv-parsed.md (cost $${llm.total().toFixed(4)}, checks ${problems.length ? "FAILED" : "passed"})`);
}
void main();
