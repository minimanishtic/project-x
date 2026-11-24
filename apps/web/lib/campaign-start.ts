// Starting a cycle (SPEC 8, D18; audit W2). The route handler only calls startCycle.
// One open campaign per user is enforced by the table (index campaigns_one_open_per_user), so two requests at once
// cannot both create one. A run that cannot be started leaves no campaign behind, and a campaign that was created
// but never got a run (the request died in between) is picked up by the next try instead of blocking it.
import type { Db } from "@app/integrations/db";
import { hasActiveSubscription } from "@app/integrations/billing/events";
import { found, must, soft } from "@app/integrations/db";

export interface StartCycleDeps {
  /** Starts the campaign run and returns its id. Called at most once per request. */
  start: (campaignId: string, userId: string) => Promise<string>;
  budgetUsd: number;
  log?: (e: unknown) => void;
}

type Result = { status: 201; body: { campaignId: string; runId: string } } | { status: 402 | 409 | 500 | 503; body: { error: string; campaignId?: string } };

export async function startCycle(db: Db, userId: string, deps: StartCycleDeps): Promise<Result> {
  const log = deps.log ?? ((e: unknown) => console.error("cycle start: run not started", e instanceof Error ? e.name : "error"));
  const profile = found(await db.from("profiles").select("cv_json, cv_status").eq("user_id", userId).single(), "profiles read");
  // The CV is read in the background while the user fills in preferences (FB4, D245), so "Start" can be reached before
  // the reading is done. A search started now would run on the old CV, which the reading then replaces under it.
  if (profile?.cv_status === "parsing") return { status: 409, body: { error: "We are still reading your CV. Start when it is done." } };
  if (!profile?.cv_json) return { status: 409, body: { error: "Upload your CV first." } };
  // Gate 1 runs inside the workflow; payment is checked after Gate 1. Starting is allowed only when paid (SPEC 8).
  if (!(await hasActiveSubscription(db, userId))) return { status: 402, body: { error: "Start your subscription first." } };

  const open = must(await db.from("campaigns").select("id, state, run_id").eq("user_id", userId).neq("state", "closed").maybeSingle(), "campaigns read");
  let campaignId: string;
  let created = false;
  if (open) {
    // Audit P5: a cycle that failed stays open until an admin closes or resumes it; say what is going on.
    if (open.state === "failed") return { status: 409, body: { error: "Your last search stopped because of a problem on our side. Our team has been alerted and will get you going again.", campaignId: open.id } };
    // Created but never started: finish the start. Anything else is a cycle in progress.
    if (open.state !== "draft" || open.run_id) return { status: 409, body: { error: "You already have an active cycle.", campaignId: open.id } };
    campaignId = open.id;
  } else {
    const { data: c, error } = await db.from("campaigns").insert({ user_id: userId, state: "draft", budget_usd: deps.budgetUsd }).select("id").single();
    // 23505: the other of two requests at once created it first.
    if (error?.code === "23505") return { status: 409, body: { error: "You already have an active cycle." } };
    if (error || !c) return { status: 500, body: { error: "Could not create the cycle." } };
    campaignId = c.id;
    created = true;
  }

  // Claim the start, so two requests picking up the same unstarted campaign start one run. The placeholder is replaced below.
  const claim = await db.from("campaigns").update({ run_id: "starting" }).eq("id", campaignId).is("run_id", null).select("id");
  if (claim.error) return { status: 500, body: { error: "Could not create the cycle." } };
  if (!claim.data?.length) return { status: 409, body: { error: "You already have an active cycle.", campaignId } };

  let runId: string;
  try {
    runId = await deps.start(campaignId, userId);
  } catch (e) {
    log(e);
    // Nothing is running for it: remove a campaign this request created, release one it picked up.
    if (created) soft(await db.from("campaigns").delete().eq("id", campaignId), "campaigns delete");
    else soft(await db.from("campaigns").update({ run_id: null }).eq("id", campaignId), "campaigns update");
    return { status: 503, body: { error: "We could not start your search. Try again in a minute." } };
  }
  const saved = await db.from("campaigns").update({ run_id: runId }).eq("id", campaignId);
  if (saved.error) log(new Error(`run id not saved: ${saved.error.message}`));
  return { status: 201, body: { campaignId, runId } };
}
