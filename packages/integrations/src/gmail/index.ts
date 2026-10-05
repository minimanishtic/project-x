// Gmail send-only adapter (BUILD_PLAN 4.1, 4.3, 4.5). Plain fetch, no googleapis SDK.
// Docs (accessed 2026-10-05):
//   OAuth web server flow: https://developers.google.com/identity/protocols/oauth2/web-server
//   OpenID Connect (id_token, sub, email): https://developers.google.com/identity/openid-connect/openid-connect
//   Scopes (gmail.send is Sensitive): https://developers.google.com/workspace/gmail/api/auth/scopes
//   messages.send: https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.messages/send
//   Threading: https://developers.google.com/workspace/gmail/api/guides/threads
//   Errors: https://developers.google.com/workspace/gmail/api/guides/handle-errors
// Safety rail (CLAUDE.md): outside production, mail goes only to EMAIL_ALLOWLIST.
import { createHash, randomBytes } from "node:crypto";
import { callVendor, type AdapterRuntime, type CallContext } from "../base/call";
import { VendorError } from "../base/errors";
import type { Fetch } from "../jobs/ats";
import { buildMime, toBase64Url, type MimeInput } from "./mime";

export { buildMime, messageIdFor, toBase64Url } from "./mime";

export const GMAIL_SCOPES = ["openid", "email", "https://www.googleapis.com/auth/gmail.send"] as const;
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";

export interface GmailConfig {
  clientId: string | undefined;
  clientSecret: string | undefined;
  redirectUri: string | undefined;
  appEnv: string;
  allowlist: string[];
}

/** The refresh token is revoked or expired (`invalid_grant`), or Gmail answered 401. The user must reconnect. */
export class MailboxRevokedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MailboxRevokedError";
  }
}

/**
 * Gmail did not accept the message (a definite 4xx or 429 answer), so nothing was sent and a later retry is safe.
 * Anything else (timeout, network, 5xx) may have sent: callers must not resend automatically.
 */
export class SendRejectedError extends Error {
  constructor(message: string, public readonly status: number, public readonly retryAfterMs?: number) {
    super(message);
    this.name = "SendRejectedError";
  }
}

export type GmailSendOutcome = { sent: true; id: string; threadId: string } | { sent: false; reason: "not_allowlisted" };

export function pkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
}

/** Payload of an id_token received directly from Google's token endpoint over TLS (OIDC: no signature check needed). */
function idTokenClaims(idToken: string): { sub: string; email: string; email_verified?: boolean } {
  const payload = idToken.split(".")[1];
  if (!payload) throw new VendorError("gmail: malformed id_token", "gmail", "terminal");
  return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { sub: string; email: string; email_verified?: boolean };
}

export class GmailAdapter {
  constructor(
    private readonly rt: AdapterRuntime,
    private readonly cfg: GmailConfig,
    private readonly log: (line: string) => void = (l) => console.info(l),
    private readonly fetchImpl: Fetch = fetch,
  ) {}

  configured(): boolean {
    return Boolean(this.cfg.clientId && this.cfg.clientSecret && this.cfg.redirectUri);
  }

  allowed(to: string): boolean {
    return this.cfg.appEnv === "production" || this.cfg.allowlist.includes(to.trim().toLowerCase());
  }

  /** Consent URL. offline + prompt=consent so Google returns a refresh token every time (it is only sent on first consent otherwise). */
  authUrl(state: string, codeChallenge: string, loginHint?: string): string {
    const p = new URLSearchParams({
      client_id: this.cfg.clientId ?? "",
      redirect_uri: this.cfg.redirectUri ?? "",
      response_type: "code",
      scope: GMAIL_SCOPES.join(" "),
      access_type: "offline",
      prompt: "consent",
      include_granted_scopes: "false",
      state,
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
    });
    if (loginHint) p.set("login_hint", loginHint);
    return `${AUTH_URL}?${p.toString()}`;
  }

  private async token(body: Record<string, string>, op: string, ctx: CallContext): Promise<{ access_token: string; refresh_token?: string; id_token?: string; scope?: string; expires_in: number }> {
    return callVendor(this.rt, {
      vendor: "gmail",
      operation: op,
      // Only non-secret parts go into the fixture hash.
      request: { grant_type: body.grant_type },
      ctx,
      requiredKey: { name: "GOOGLE_OAUTH_CLIENT_SECRET", value: this.cfg.clientSecret },
      live: async () => {
        const res = await this.fetchImpl(TOKEN_URL, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ client_id: this.cfg.clientId ?? "", client_secret: this.cfg.clientSecret ?? "", ...body }).toString(),
          signal: AbortSignal.timeout(15_000),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string; access_token?: string };
        if (data.error === "invalid_grant") throw new MailboxRevokedError("Google refused the saved access (invalid_grant). Reconnect Gmail.");
        if (!res.ok || !data.access_token) throw new VendorError(`gmail token HTTP ${res.status} ${data.error ?? ""}`.trim(), "gmail", res.status >= 500 || res.status === 429 ? "retryable" : "terminal", res.status);
        return { result: data as never, units: 1, costUsd: 0 };
      },
    });
  }

  /** Exchanges the consent code. Requires the gmail.send scope to have been granted (granular consent can drop it). */
  async exchangeCode(code: string, codeVerifier: string, ctx: CallContext): Promise<{ refreshToken: string; email: string; sub: string }> {
    const t = await this.token({ grant_type: "authorization_code", code, code_verifier: codeVerifier, redirect_uri: this.cfg.redirectUri ?? "" }, "token.exchange", ctx);
    if (!t.scope?.split(" ").includes(GMAIL_SCOPES[2])) throw new VendorError("gmail: send permission was not granted", "gmail", "terminal");
    if (!t.refresh_token || !t.id_token) throw new VendorError("gmail: no refresh token or id_token returned", "gmail", "terminal");
    const claims = idTokenClaims(t.id_token);
    return { refreshToken: t.refresh_token, email: claims.email.toLowerCase(), sub: claims.sub };
  }

  async accessToken(refreshToken: string, ctx: CallContext): Promise<string> {
    return (await this.token({ grant_type: "refresh_token", refresh_token: refreshToken }, "token.refresh", ctx)).access_token;
  }

  async revoke(refreshToken: string): Promise<void> {
    await this.fetchImpl(REVOKE_URL, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token: refreshToken }).toString(), signal: AbortSignal.timeout(15_000) }).catch(() => undefined);
  }

  /**
   * Sends one message. At most once: no automatic retry inside this call (a timeout may still have sent).
   * Throws MailboxRevokedError (401 / invalid_grant), SendRejectedError (definite 4xx/429), or anything else = unknown outcome.
   */
  async send(refreshToken: string, m: MimeInput & { threadId?: string | null; idempotencyKey: string }, ctx: CallContext): Promise<GmailSendOutcome> {
    if (!this.allowed(m.to)) {
      this.log(`[gmail skipped: not in EMAIL_ALLOWLIST outside production] ${m.idempotencyKey}`);
      return { sent: false, reason: "not_allowlisted" };
    }
    const access = await this.accessToken(refreshToken, ctx);
    const raw = toBase64Url(buildMime(m));
    const r = await callVendor({ ...this.rt, retry: { ...this.rt.retry, maxAttempts: 1 } }, {
      vendor: "gmail",
      operation: "messages.send",
      request: { idempotencyKey: m.idempotencyKey },
      ctx,
      live: async () => {
        const res = await this.fetchImpl(SEND_URL, {
          method: "POST",
          headers: { authorization: `Bearer ${access}`, "content-type": "application/json" },
          body: JSON.stringify(m.threadId ? { raw, threadId: m.threadId } : { raw }),
          signal: AbortSignal.timeout(30_000),
        });
        if (res.status === 401) throw new MailboxRevokedError("Gmail rejected the access token (401). Reconnect Gmail.");
        if (res.status >= 400 && res.status < 500) {
          const ra = Number(res.headers.get("retry-after"));
          const detail = await res.text().catch(() => "");
          throw new SendRejectedError(`gmail send HTTP ${res.status}: ${detail.slice(0, 300)}`, res.status, Number.isFinite(ra) && ra > 0 ? ra * 1000 : undefined);
        }
        if (!res.ok) throw new VendorError(`gmail send HTTP ${res.status}`, "gmail", "terminal", res.status);
        const data = (await res.json()) as { id: string; threadId: string };
        // Quota: 100 units per send (https://developers.google.com/workspace/gmail/api/reference/quota). No money cost.
        return { result: data, units: 100, costUsd: 0 };
      },
    });
    return { sent: true, id: r.id, threadId: r.threadId };
  }
}
