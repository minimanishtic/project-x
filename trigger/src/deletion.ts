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

async function removeFolder(db: Db, bucket: string, prefix: string): Promise<number> {
  let removed = 0;
  // Storage lists one level; generated/{user}/ has nested folders, so walk them.
  const walk = async (path: string): Promise<void> => {
    const { data } = await db.storage.from(bucket).list(path, { limit: 1000 });
    const files: string[] = [];
    for (const item of data ?? []) {
      const full = `${path}/${item.name}`;
      if (item.id === null) await walk(full);
      else files.push(full);
    }
    if (files.length) {
      await db.storage.from(bucket).remove(files);
      removed += files.length;
    }
  };
  await walk(prefix);
  return removed;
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
      const { error } = await deps.db.auth.admin.deleteUser(userId); // cascades to every per-user row
      if (error) throw new Error(error.message);
      // Audit log kept 24 months (SPEC 7); the user reference is nulled by the cascade.
      must(await deps.db.from("audit_log").insert({ action: "account.deleted", entity: "auth.users", entity_id: userId, after_json: { files_removed: files } }), "audit_log insert");
      deleted.push(userId);
    } catch (e) {
      failed.push({ userId, error: e instanceof Error ? e.message : String(e) });
      deps.log?.(`[deletion] ${userId} failed: ${e instanceof Error ? e.message : e}`);
    }
  }
  return { deleted, failed };
}
