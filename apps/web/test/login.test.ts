import { describe, expect, it } from "vitest";
import { emailTypoSuggestion, loginErrorMessage, requestSignInLink } from "../lib/login";

describe("emailTypoSuggestion: catch a mistyped mail provider before a link is sent", () => {
  it("suggests the provider when the domain is one slip away from it", () => {
    expect(emailTypoSuggestion("mini@gmai.com")).toBe("mini@gmail.com"); // a letter missing (staging, 2026-11-20)
    expect(emailTypoSuggestion("a@gmial.com")).toBe("a@gmail.com"); // two letters swapped
    expect(emailTypoSuggestion("a@gmail.con")).toBe("a@gmail.com"); // one wrong letter
    expect(emailTypoSuggestion("a@gmail.co")).toBe("a@gmail.com");
    expect(emailTypoSuggestion("a@hotmial.com")).toBe("a@hotmail.com");
    expect(emailTypoSuggestion("a@yahooo.com")).toBe("a@yahoo.com");
    expect(emailTypoSuggestion("a@iclod.com")).toBe("a@icloud.com");
  });

  it("keeps the part before the @ exactly as typed", () => {
    expect(emailTypoSuggestion("A.B+jobs@Outlok.com")).toBe("A.B+jobs@outlook.com");
  });

  it("leaves correct providers, real look-alike domains and company domains alone", () => {
    for (const ok of ["a@gmail.com", "a@GMAIL.com", "a@ymail.com", "a@mail.com", "a@email.com", "a@gmx.com", "a@yahoo.co.uk", "a@proton.me", "a@acme.io", "a@mixpanel.com"]) {
      expect(emailTypoSuggestion(ok)).toBeNull();
    }
  });

  it("returns nothing for text that is not an address", () => {
    for (const bad of ["", "gmai.com", "a@", "@gmai.com"]) expect(emailTypoSuggestion(bad)).toBeNull();
  });
});

describe("loginErrorMessage: say what happened and what to do", () => {
  it("explains the hourly email limit and points at a link already sent", () => {
    const m = loginErrorMessage({ code: "over_email_send_rate_limit", status: 429 });
    expect(m).toMatch(/Too many sign-in emails/);
    expect(m).toMatch(/about an hour/);
  });

  it("explains too many attempts from one place", () => {
    expect(loginErrorMessage({ code: "over_request_rate_limit", status: 429 })).toMatch(/Too many attempts/);
    expect(loginErrorMessage({ status: 429 })).toMatch(/Too many attempts/);
  });

  it("explains a request that took too long", () => {
    expect(loginErrorMessage("timeout")).toMatch(/taking too long/);
  });

  it("falls back to a plain message, with no internals", () => {
    const m = loginErrorMessage({ code: "unexpected_failure", status: 500, message: "pq: connection refused" } as never);
    expect(m).toBe("We could not send the link. Try again in a minute.");
    expect(loginErrorMessage(null)).toBe("We could not send the link. Try again in a minute.");
  });
});

describe("requestSignInLink: decide before any email is sent", () => {
  const ok = async () => ({ error: null });
  function recorder(result: { error: { code?: string; status?: number } | null } = { error: null }) {
    const sent: string[] = [];
    return { sent, send: async (email: string) => (sent.push(email), result) };
  }

  it("asks before sending to a mistyped mail provider, and sends nothing (staging, 2026-11-20)", async () => {
    const r = recorder();
    const state = await requestSignInLink({ email: "mini@gmai.com" }, r.send);
    expect(state).toMatchObject({ status: "confirm", typed: "mini@gmai.com", suggested: "mini@gmail.com" });
    expect(r.sent).toEqual([]);
  });

  it("sends to exactly the address the user confirmed, either one", async () => {
    const a = recorder();
    expect((await requestSignInLink({ email: "mini@gmail.com", confirmed: true }, a.send)).status).toBe("sent");
    expect(a.sent).toEqual(["mini@gmail.com"]);
    const b = recorder();
    const kept = await requestSignInLink({ email: "mini@gmai.com", confirmed: true }, b.send);
    expect(kept).toMatchObject({ status: "sent", message: "Check mini@gmai.com for a sign-in link." });
    expect(b.sent).toEqual(["mini@gmai.com"]);
  });

  it("sends straight away to an address with no likely typo, trimmed", async () => {
    const r = recorder();
    const state = await requestSignInLink({ email: "  pat@acme.io " }, r.send);
    expect(state).toEqual({ status: "sent", message: "Check pat@acme.io for a sign-in link." });
    expect(r.sent).toEqual(["pat@acme.io"]);
  });

  it("rejects text that is not an address without sending", async () => {
    const r = recorder();
    for (const bad of ["", "pat", "pat@", "pat@acme"]) {
      expect(await requestSignInLink({ email: bad }, r.send)).toEqual({ status: "error", message: "Enter a valid email address." });
    }
    expect(r.sent).toEqual([]);
  });

  it("explains the hourly email limit instead of a generic failure", async () => {
    const r = recorder({ error: { code: "over_email_send_rate_limit", status: 429 } });
    const state = await requestSignInLink({ email: "pat@acme.io" }, r.send);
    expect(state.status).toBe("error");
    expect(state.message).toMatch(/Too many sign-in emails/);
  });

  it("gives up with a message when the send never answers, instead of waiting forever", async () => {
    const never = () => new Promise<{ error: null }>(() => {});
    const state = await requestSignInLink({ email: "pat@acme.io" }, never, { timeoutMs: 20 });
    expect(state).toEqual({ status: "error", message: "This is taking too long. Check your connection and try again." });
  });

  it("turns a thrown send into the plain message", async () => {
    const boom = async () => {
      throw new Error("fetch failed");
    };
    expect(await requestSignInLink({ email: "pat@acme.io" }, boom)).toEqual({ status: "error", message: "We could not send the link. Try again in a minute." });
  });

  it("reports each failure to the log hook with its kind and code, never the address", async () => {
    const seen: unknown[] = [];
    const log = (kind: string, detail?: Record<string, unknown>) => void seen.push([kind, detail]);
    await requestSignInLink({ email: "pat@acme.io" }, async () => ({ error: { code: "over_email_send_rate_limit", status: 429 } }), { log });
    await requestSignInLink({ email: "pat@acme.io" }, () => new Promise(() => {}), { timeoutMs: 10, log });
    expect(seen).toEqual([
      ["not_sent", { code: "over_email_send_rate_limit", status: 429 }],
      ["timeout", undefined],
    ]);
    expect(JSON.stringify(seen)).not.toContain("pat@acme.io");
    void ok;
  });
});
