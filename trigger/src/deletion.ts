// Account deletion job (SPEC 7: deletion on request within 7 days). Runs daily; completes every pending request.
import type { Db } from "@app/integrations/db";
import { must } from "@app/integrations/db";

export interface DeletionDeps {
  db: Db;
  /** Cancels the Stripe subscription immediately. Absent when no Stripe key is configured (no real subscription). */
  cancelSubscription?: (stripeSubscriptionId: string) => Promise<void>;
  /** Cancels the Razorpay subscription immediately (D122). Absent when no Razorpay key is configured. */
  cancelRazorpay?: (razorpaySubscriptionId: string) => Promise<void>;
  log?: (line: string) => void;
}

const PAGE = 1000;

/**
 * Removes every file under a folder and returns how many. Audit P10: listing and removal errors used to be ignored
 * and only the first 1,000 entries of a folder were seen, so a CV could outlive its account. Every file is listed
 * first (paged; https://supabase.com/docs/reference/javascript/file-buckets-list), then removed; any error throws,
 * which leaves the deletion request pending for the next daily run.
 */
async function removeFolder(db: Db, bucket: string, prefix: string): Promise<number> {
  const files: string[] = [];
  // Storage lists one level; generated/{user}/ has nested folders, so walk them.
  const walk = async (path: string): Promise<void> => {
    for (let offset = 0; ; offset += PAGE) {
      const { data, error } = await db.storage.from(bucket).list(path, { limit: PAGE, offset, sortBy: { column: "name", order: "asc" } });
      if (error) throw new Error(`list files in ${bucket}: ${error.message}`);
      for (const item of data ?? []) {
        const full = `${path}/${item.name}`;
        if (item.id === null) await walk(full);
        else files.push(full);
      }
      if ((data ?? []).length < PAGE) break;
    }
  };
  await walk(prefix);
  for (let i = 0; i < files.length; i += 100) {
    const { error } = await db.storage.from(bucket).remove(files.slice(i, i + 100));
    if (error) throw new Error(`remove files in ${bucket}: ${error.message}`);
  }
  return files.length;
}

/**
 * Audit D2: rows that outlive the account must not keep its personal data. agent_runs and audit_log keep their rows
 * when the user is deleted (the user reference becomes null), and they held the parsed CV, tailored CVs, message
 * drafts and edited text. Their payloads are cleared here, while the rows can still be found by user. The audit trail
 * keeps what happened and when (SPEC 7: 24 months), without the content.
 */
async function clearPersonalPayloads(db: Db, userId: string): Promise<{ agentRuns: number; auditRows: number }> {
  const runs = must(await db.from("agent_runs").update({ output_json: null }).eq("user_id", userId).not("output_json", "is", null).select("id"), "agent_runs update");
  const audits = must(await db.from("audit_log").update({ before_json: null, after_json: { removed: "account deleted" } }).eq("subject_user_id", userId).select("id"), "audit_log update");
  return { agentRuns: runs?.length ?? 0, auditRows: audits?.length ?? 0 };
}

export async function processDeletions(deps: DeletionDeps, now = new Date()): Promise<{ deleted: string[]; failed: { userId: string; error: string }[] }> {
  const { data, error } = await deps.db.from("profiles").select("user_id").not("deletion_requested_at", "is", null).lte("deletion_requested_at", now.toISOString());
  if (error) throw new Error(`read deletion requests: ${error.message}`);
  const deleted: string[] = [];
  const failed: { userId: string; error: string }[] = [];
  for (const { user_id: userId } of data ?? []) {
    try {
      const sub = must(await deps.db.from("subscriptions").select("provider, stripe_subscription_id, razorpay_subscription_id, status, provider_status").eq("user_id", userId).maybeSingle(), "subscriptions read");
      if (sub?.provider !== "razorpay" && sub?.stripe_subscription_id && ["active", "trialing", "past_due"].includes(sub.status)) {
        if (!deps.cancelSubscription) throw new Error("NEEDS-KEY: STRIPE_SECRET_KEY to cancel the subscription before deleting");
        await deps.cancelSubscription(sub.stripe_subscription_id);
      }
      // Razorpay: anything that could still charge (authenticated, active, pending, halted, paused) is cancelled now.
      if (sub?.provider === "razorpay" && sub.razorpay_subscription_id && !["cancelled", "completed", "expired", "created"].includes(sub.provider_status ?? "")) {
        if (!deps.cancelRazorpay) throw new Error("NEEDS-KEY: RAZORPAY_KEY_ID to cancel the subscription before deleting");
        await deps.cancelRazorpay(sub.razorpay_subscription_id);
      }
      const files = (await removeFolder(deps.db, "cvs", userId)) + (await removeFolder(deps.db, "generated", userId));
      // Before the user row goes: clear what the rows that stay behind hold about this person (audit D2).
      const cleared = await clearPersonalPayloads(deps.db, userId);
      // Per-user tables cascade. agent_runs, usage_ledger and audit_log keep their rows with no user; contact_touches
      // keeps the touch with no user, so other users are still kept off a person who was just written to.
      const { error } = await deps.db.auth.admin.deleteUser(userId);
      if (error) throw new Error(error.message);
      // Audit log kept 24 months (SPEC 7); the user reference is nulled by the cascade.
      must(await deps.db.from("audit_log").insert({ action: "account.deleted", entity: "auth.users", entity_id: userId, after_json: { files_removed: files, agent_runs_cleared: cleared.agentRuns, audit_rows_cleared: cleared.auditRows } }), "audit_log insert");
      deleted.push(userId);
    } catch (e) {
      failed.push({ userId, error: e instanceof Error ? e.message : String(e) });
      deps.log?.(`[deletion] ${userId} failed: ${e instanceof Error ? e.message : e}`);
    }
  }
  return { deleted, failed };
}
