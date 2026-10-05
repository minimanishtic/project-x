import { describe, expect, it, vi } from "vitest";
import { FixtureStore, MemoryLedger } from "../src/base";
import { GmailAdapter, MailboxRevokedError, pkcePair, SendRejectedError } from "../src/gmail";

const rt = () => ({ mode: "off" as const, fixtures: new FixtureStore("/tmp/claude-501/fx-gmail"), ledger: new MemoryLedger(), retry: { sleep: async () => {} } });
const cfg = { clientId: "cid", clientSecret: "secret", redirectUri: "http://localhost:3000/api/gmail/callback", appEnv: "staging", allowlist: ["ok@example.test"] };
const ctx = { userId: null, campaignId: null, step: "send" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
const idToken = (claims: object) => `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;
const msg = { from: "me@gmail.com", to: "ok@example.test", subject: "Idea", text: "Hi", idempotencyKey: "send:m1" };

function fakeFetch(sendResponse: () => Response | Promise<Response>) {
  return vi.fn(async (url: string, _init?: RequestInit) => {
    if (url.includes("oauth2.googleapis.com/token")) return json({ access_token: "at", expires_in: 3599 });
    return sendResponse();
  });
}

describe("Gmail adapter (4.1, 4.3, 4.5, 4.8)", () => {
  it("builds a consent URL with send-only scope, offline access, consent prompt and PKCE", () => {
    const g = new GmailAdapter(rt(), cfg);
    const { challenge, verifier } = pkcePair();
    expect(verifier).not.toBe(challenge);
    const u = new URL(g.authUrl("st", challenge));
    expect(u.searchParams.get("scope")).toBe("openid email https://www.googleapis.com/auth/gmail.send");
    expect(u.searchParams.get("access_type")).toBe("offline");
    expect(u.searchParams.get("prompt")).toBe("consent");
    expect(u.searchParams.get("code_challenge_method")).toBe("S256");
    expect(u.searchParams.get("state")).toBe("st");
  });

  it("exchanges the code and reads email and sub from the id_token", async () => {
    const f = vi.fn(async () => json({ access_token: "at", refresh_token: "rt", scope: "openid https://www.googleapis.com/auth/gmail.send email", id_token: idToken({ sub: "123", email: "Me@Gmail.com" }), expires_in: 3599 }));
    const r = await new GmailAdapter(rt(), cfg, () => {}, f as never).exchangeCode("code", "verifier", ctx);
    expect(r).toEqual({ refreshToken: "rt", email: "me@gmail.com", sub: "123" });
    const body = new URLSearchParams(String((f.mock.calls[0] as unknown as [string, RequestInit])[1].body));
    expect(body.get("grant_type")).toBe("authorization_code");
    expect(body.get("code_verifier")).toBe("verifier");
  });

  it("refuses a grant where the user unticked the send permission", async () => {
    const f = vi.fn(async () => json({ access_token: "at", refresh_token: "rt", scope: "openid email", id_token: idToken({ sub: "1", email: "a@b.c" }), expires_in: 1 }));
    await expect(new GmailAdapter(rt(), cfg, () => {}, f as never).exchangeCode("c", "v", ctx)).rejects.toThrow(/send permission/);
  });

  it("never sends to an address outside EMAIL_ALLOWLIST outside production", async () => {
    const f = fakeFetch(() => json({ id: "x", threadId: "t" }));
    const log = vi.fn();
    const r = await new GmailAdapter(rt(), cfg, log, f as never).send("rt", { ...msg, to: "stranger@example.test" }, ctx);
    expect(r).toEqual({ sent: false, reason: "not_allowlisted" });
    expect(f).not.toHaveBeenCalled();
    expect(log.mock.calls[0]![0]).toMatch(/EMAIL_ALLOWLIST/);
  });

  it("sends base64url raw with threadId for follow-ups", async () => {
    const f = fakeFetch(() => json({ id: "g1", threadId: "t1", labelIds: ["SENT"] }));
    const r = await new GmailAdapter(rt(), cfg, () => {}, f as never).send("rt", { ...msg, threadId: "t0", inReplyTo: "<a@b>" }, ctx);
    expect(r).toEqual({ sent: true, id: "g1", threadId: "t1" });
    const [url, init] = f.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toBe("https://gmail.googleapis.com/gmail/v1/users/me/messages/send");
    const body = JSON.parse(String(init.body));
    expect(body.threadId).toBe("t0");
    expect(Buffer.from(body.raw, "base64url").toString()).toContain("In-Reply-To: <a@b>");
  });

  it("maps invalid_grant and 401 to MailboxRevokedError", async () => {
    const revokedRefresh = vi.fn(async () => json({ error: "invalid_grant", error_description: "Token has been expired or revoked." }, 400));
    await expect(new GmailAdapter(rt(), cfg, () => {}, revokedRefresh as never).send("rt", msg, ctx)).rejects.toBeInstanceOf(MailboxRevokedError);
    await expect(new GmailAdapter(rt(), cfg, () => {}, fakeFetch(() => json({}, 401)) as never).send("rt", msg, ctx)).rejects.toBeInstanceOf(MailboxRevokedError);
  });

  it("reports a definite rejection (429) as SendRejectedError with retry-after", async () => {
    const f = fakeFetch(() => new Response("{}", { status: 429, headers: { "retry-after": "60" } }));
    const err = await new GmailAdapter(rt(), cfg, () => {}, f as never).send("rt", msg, ctx).catch((e) => e);
    expect(err).toBeInstanceOf(SendRejectedError);
    expect(err.retryAfterMs).toBe(60_000);
  });

  it("never retries a send whose outcome is unknown (5xx or timeout)", async () => {
    const f = fakeFetch(() => json({}, 503));
    await expect(new GmailAdapter(rt(), cfg, () => {}, f as never).send("rt", msg, ctx)).rejects.not.toBeInstanceOf(SendRejectedError);
    expect(f.mock.calls.filter((c) => String(c[0]).includes("messages/send"))).toHaveLength(1);
    const t = fakeFetch(() => Promise.reject(Object.assign(new Error("timeout"), { name: "TimeoutError" })));
    await expect(new GmailAdapter(rt(), cfg, () => {}, t as never).send("rt", msg, ctx)).rejects.toThrow();
    expect(t.mock.calls.filter((c) => String(c[0]).includes("messages/send"))).toHaveLength(1);
  });
});
