// Local in-process runner (APP_ENV=local and no TRIGGER_SECRET_KEY only). Runs the same workflow code inside the
// Next.js server process so the product works end to end on a laptop and in e2e tests. Not durable: a restart
// drops waiting runs (their gates then fail to resume with a visible error). Staging and production use Trigger.dev.
import { serverEnv } from "@app/core/env";
import { createServiceClient } from "@app/integrations/db";
import { cvReadingCrashed, parseCv } from "./cv";
import { renderAssignment } from "./render";
import { buildDeps, llmFor, notifyDeps } from "./deps";
import { sendDraftsReady } from "./notify";
import type { TokenRuntime } from "./gate";
import { recordRunFailure, runCampaign, runCompanyPipeline, type WorkflowDeps } from "./workflow";
import { FixtureStore } from "@app/integrations/base";
import { DbLedger } from "@app/integrations/db";

type Result = { ok: true; output: unknown } | { ok: false };

class LocalTokens implements TokenRuntime {
  private waiters = new Map<string, (r: Result) => void>();
  private done = new Map<string, unknown>();
  private keys = new Map<string, string>();
  private created = new Set<string>();
  async createToken(opts: { idempotencyKey: string }) {
    let id = this.keys.get(opts.idempotencyKey);
    if (!id) {
      id = `local_waitpoint_${crypto.randomUUID()}`;
      this.keys.set(opts.idempotencyKey, id);
      this.created.add(id);
    }
    return { id };
  }
  waitForToken(id: string): Promise<Result> {
    if (this.done.has(id)) return Promise.resolve({ ok: true, output: this.done.get(id) });
    return new Promise((resolve) => this.waiters.set(id, resolve));
  }
  /** Like Trigger.dev, a token may be completed before the run starts waiting on it. */
  async complete(id: string, output: unknown): Promise<void> {
    if (!this.created.has(id)) throw new Error("This step is not known to this worker (the local worker was restarted). Start a new cycle.");
    if (this.done.has(id)) throw new Error("This step was already decided.");
    this.done.set(id, output);
    const w = this.waiters.get(id);
    this.waiters.delete(id);
    w?.({ ok: true, output });
  }
}

interface LocalState {
  tokens: LocalTokens;
  running: Set<Promise<unknown>>;
  errors: { at: string; job: string; message: string }[];
}

function state(): LocalState {
  const g = globalThis as unknown as { __projectXLocalRunner?: LocalState };
  g.__projectXLocalRunner ??= { tokens: new LocalTokens(), running: new Set(), errors: [] };
  return g.__projectXLocalRunner;
}

export function assertLocal(): void {
  const env = serverEnv();
  if (env.APP_ENV !== "local" || env.TRIGGER_SECRET_KEY) throw new Error("The local runner is only for APP_ENV=local without TRIGGER_SECRET_KEY.");
}

function background(job: string, fn: () => Promise<unknown>, onFailure?: (e: unknown) => Promise<void>): void {
  const s = state();
  const p = fn()
    .catch(async (e) => {
      s.errors.push({ at: new Date().toISOString(), job, message: e instanceof Error ? e.message : String(e) });
      console.error(`[local-runner] ${job} failed:`, e);
      // Same as Trigger.dev onFailure (no retries locally).
      await onFailure?.(e).catch((err) => console.error(`[local-runner] ${job} onFailure failed:`, err));
    })
    .finally(() => s.running.delete(p));
  s.running.add(p);
}

function deps(): WorkflowDeps {
  return buildDeps(async (userCompanyId): Promise<void> => pipeline(userCompanyId), state().tokens);
}

function pipeline(userCompanyId: string): void {
  background(`company-pipeline:${userCompanyId}`, () => runCompanyPipeline(deps(), userCompanyId), async (error) => {
    const d = deps();
    await recordRunFailure(d.db, d.ops, { userCompanyId, error });
  });
}

export const localRunner = {
  startCampaign(campaignId: string): string {
    assertLocal();
    background(`campaign:${campaignId}`, () => runCampaign(deps(), campaignId), async (error) => {
      const d = deps();
      await recordRunFailure(d.db, d.ops, { campaignId, error });
    });
    return `local:${campaignId}`;
  },
  startPipeline(userCompanyId: string): string {
    assertLocal();
    pipeline(userCompanyId);
    return `local:${userCompanyId}`;
  },
  parseCv(userId: string, path: string): void {
    assertLocal();
    const env = serverEnv();
    const db = createServiceClient(env);
    const llm = llmFor(env, db, { mode: env.FIXTURE_MODE, fixtures: new FixtureStore(), ledger: new DbLedger(db) });
    background(`parse-cv:${userId}`, () => parseCv({ db, llm }, userId, path), (e) => cvReadingCrashed({ db }, userId, path, e));
  },
  renderAssignment(assignmentId: string): void {
    assertLocal();
    const d = deps();
    background(`render:${assignmentId}`, () => renderAssignment(d.db, d.storage.upload, assignmentId));
  },
  draftsReady(gateId: string): void {
    assertLocal();
    const n = notifyDeps();
    background(`drafts-ready:${gateId}`, () => sendDraftsReady(n.db, n.resend, n.appUrl, gateId));
  },
  async completeToken(id: string, output: unknown): Promise<void> {
    assertLocal();
    await state().tokens.complete(id, output);
  },
  /** Test and debug helper. */
  async idle(): Promise<void> {
    while (state().running.size) await Promise.allSettled([...state().running]);
  },
  errors(): LocalState["errors"] {
    return state().errors;
  },
};
