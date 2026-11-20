// Mailbox connect and disconnect (BUILD_PLAN 4.1). Owner-scoped; tokens go to Vault through the service-role RPC.
import type { Db } from "@app/integrations/db";
import type { GmailAdapter } from "@app/integrations/gmail";
import { must, soft } from "@app/integrations/db";

export type ConnectResult = { ok: true; email: string } | { ok: false; reason: "taken" | "failed"; message: string };

export async function connectMailbox(db: Db, gmail: GmailAdapter, userId: string, code: string, verifier: string, now = new Date()): Promise<ConnectResult> {
  let grant: { refreshToken: string; email: string; sub: string };
  try {
    grant = await gmail.exchangeCode(code, verifier, { userId, campaignId: null, step: "gmail.connect" });
  } catch (e) {
    return { ok: false, reason: "failed", message: e instanceof Error && /send permission/.test(e.message) ? "Gmail did not give us permission to send. Connect again and keep the send box ticked." : "We could not connect Gmail. Try again." };
  }
  // One Gmail account sends for one user only, so caps and collision control stay per person.
  const other = must(await db.from("mailboxes").select("user_id").eq("google_sub", grant.sub).neq("user_id", userId).maybeSingle(), "mailboxes read");
  if (other) {
    await gmail.revoke(grant.refreshToken);
    return { ok: false, reason: "taken", message: "This Gmail account is already connected to another account." };
  }
  const { data: mb, error } = await db
    .from("mailboxes")
    .upsert({ user_id: userId, email: grant.email, google_sub: grant.sub, status: "connected", connected_at: now.toISOString(), revoked_at: null, last_error: null, reconnect_notified_at: null, updated_at: now.toISOString() }, { onConflict: "user_id" })
    .select("id")
    .single();
  if (error || !mb) throw new Error(`save mailbox: ${error?.message}`);
  const { error: tokErr } = await db.rpc("mailbox_token_put", { p_mailbox_id: mb.id, p_token: grant.refreshToken });
  if (tokErr) throw new Error(`store token: ${tokErr.message}`);
  soft(await db.from("events").insert({ user_id: userId, name: "gmail.connected", props_json: {} }), "events insert");
  return { ok: true, email: grant.email };
}

export async function disconnectMailbox(db: Db, gmail: GmailAdapter, userId: string): Promise<void> {
  const mb = must(await db.from("mailboxes").select("id").eq("user_id", userId).maybeSingle(), "mailboxes read");
  if (!mb) return;
  const token = must(await db.rpc("mailbox_token_get", { p_mailbox_id: mb.id }), "mailbox_token_get rpc");
  if (token) await gmail.revoke(token);
  // Deleting the row deletes the Vault secret (trigger). Approved emails stay; copy-to-send still works.
  must(await db.from("mailboxes").delete().eq("id", mb.id), "mailboxes delete");
  soft(await db.from("events").insert({ user_id: userId, name: "gmail.disconnected", props_json: {} }), "events insert");
}
