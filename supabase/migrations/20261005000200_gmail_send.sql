-- Phase 4: Gmail send-only (BUILD_PLAN 4.1 to 4.6). Refresh tokens live in Supabase Vault, never in a table column.
-- Vault docs (accessed 2026-10-05): https://supabase.com/docs/guides/database/vault

-- Mailboxes: one per user, keyed on Google's stable `sub` (OIDC: never key on email).
alter table public.mailboxes
  add column google_sub text,
  add column connected_at timestamptz,
  add column revoked_at timestamptz,
  add column last_error text,
  add column reconnect_notified_at timestamptz;
alter table public.mailboxes drop constraint mailboxes_status_check;
alter table public.mailboxes add constraint mailboxes_status_check check (status in ('connected', 'revoked', 'disconnected'));
create unique index mailboxes_one_per_user on public.mailboxes (user_id);
grant select (connected_at, revoked_at) on public.mailboxes to authenticated;

-- Outreach: send states. `sending` is claimed before the Gmail call; `send_unknown` means the request may have
-- reached Gmail (timeout or 5xx) so we never resend automatically (zero duplicates, D80).
alter table public.outreach_messages drop constraint outreach_messages_status_check;
alter table public.outreach_messages add constraint outreach_messages_status_check
  check (status in ('draft', 'admin_review', 'approved', 'scheduled', 'sending', 'send_unknown', 'sent', 'skipped', 'cancelled', 'bounced'));
alter table public.outreach_messages
  add column rfc_message_id text,
  add column send_via text check (send_via in ('gmail', 'manual')),
  add column send_attempts integer not null default 0,
  add column send_error text,
  add column bounced_at timestamptz;
create index outreach_messages_send_queue on public.outreach_messages (status, followup_confirmed_at) where status = 'approved';

-- The user's own timezone, captured from the browser; fallback for the send window when company HQ is unknown.
alter table public.profiles add column timezone text;
grant update (timezone) on public.profiles to authenticated;

-- Token access only through these two functions, executable by service_role only.
create or replace function public.mailbox_token_put(p_mailbox_id uuid, p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_secret uuid;
begin
  select vault_secret_id into v_secret from public.mailboxes where id = p_mailbox_id for update;
  if not found then
    raise exception 'mailbox % not found', p_mailbox_id;
  end if;
  if v_secret is null then
    v_secret := vault.create_secret(p_token, 'gmail_refresh_' || p_mailbox_id::text, 'Gmail refresh token (gmail.send)');
    update public.mailboxes set vault_secret_id = v_secret where id = p_mailbox_id;
  else
    perform vault.update_secret(v_secret, p_token);
  end if;
end;
$$;

create or replace function public.mailbox_token_get(p_mailbox_id uuid)
returns text
language sql
security definer
set search_path = ''
stable
as $$
  select s.decrypted_secret
  from public.mailboxes m
  join vault.decrypted_secrets s on s.id = m.vault_secret_id
  where m.id = p_mailbox_id;
$$;

-- Deleting a mailbox removes its secret too.
create or replace function public.mailbox_token_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.vault_secret_id is not null then
    delete from vault.secrets where id = old.vault_secret_id;
  end if;
  return old;
end;
$$;
create trigger mailboxes_delete_secret after delete on public.mailboxes for each row execute function public.mailbox_token_delete();

revoke all on function public.mailbox_token_put(uuid, text) from public, anon, authenticated;
revoke all on function public.mailbox_token_get(uuid) from public, anon, authenticated;
revoke all on function public.mailbox_token_delete() from public, anon, authenticated;
grant execute on function public.mailbox_token_put(uuid, text) to service_role;
grant execute on function public.mailbox_token_get(uuid) to service_role;
