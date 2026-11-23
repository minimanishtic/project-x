import { describe, expect, it } from "vitest";
import { emailTypoSuggestion, loginErrorMessage, passwordSignIn, passwordSignUp, requestPasswordReset, setNewPassword } from "../lib/login";

describe("emailTypoSuggestion: catch a mistyped mail provider before an account is made", () => {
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
  it("does not say which of the email and the password was wrong, and points at the way back in", () => {
    const m = loginErrorMessage({ code: "invalid_credentials", status: 400 }, "sign_in");
    expect(m).toMatch(/email and password do not match/);
    expect(m).toMatch(/Forgot password/);
  });

  it("sends someone whose address already has an account to sign in", () => {
    for (const code of ["user_already_exists", "email_exists"]) {
      expect(loginErrorMessage({ code, status: 422 }, "sign_up")).toBe("This email already has an account. Sign in instead.");
    }
  });

  it("explains a password the service finds too weak, and one that was used before", () => {
    expect(loginErrorMessage({ code: "weak_password", status: 422 }, "sign_up")).toMatch(/at least 8 characters/);
    expect(loginErrorMessage({ code: "same_password", status: 422 }, "new_password")).toMatch(/not used on this account/);
  });

  it("sends someone who must sign in again before changing a password to the reset email", () => {
    // Settings links to the new-password page. If the project asks for a recent sign-in, the way through is the email.
    const m = loginErrorMessage({ code: "reauthentication_needed", status: 400 }, "new_password");
    expect(m).toMatch(/Sign out/);
    expect(m).toMatch(/Forgot password/);
  });

  it("explains an address that still has to be confirmed", () => {
    expect(loginErrorMessage({ code: "email_not_confirmed", status: 400 }, "sign_in")).toMatch(/Confirm your email first/);
  });

  it("explains the hourly email limit", () => {
    const m = loginErrorMessage({ code: "over_email_send_rate_limit", status: 429 }, "reset");
    expect(m).toMatch(/Too many emails/);
    expect(m).toMatch(/about an hour/);
  });

  it("explains too many attempts from one place", () => {
    expect(loginErrorMessage({ code: "over_request_rate_limit", status: 429 }, "sign_in")).toMatch(/Too many attempts/);
    expect(loginErrorMessage({ status: 429 }, "sign_up")).toMatch(/Too many attempts/);
  });

  it("explains a request that took too long", () => {
    expect(loginErrorMessage("timeout", "sign_in")).toMatch(/taking too long/);
  });

  it("falls back to a plain message for each step, with no internals", () => {
    const odd = { code: "unexpected_failure", status: 500, message: "pq: connection refused" } as never;
    expect(loginErrorMessage(odd, "sign_in")).toBe("We could not sign you in. Try again in a minute.");
    expect(loginErrorMessage(null, "sign_up")).toBe("We could not create your account. Try again in a minute.");
    expect(loginErrorMessage(null, "reset")).toBe("We could not send the email. Try again in a minute.");
    expect(loginErrorMessage(null, "new_password")).toBe("We could not save your password. Try again in a minute.");
  });
});

type Result = { error: { code?: string; status?: number } | null; signedIn?: boolean };

/** Stands in for the sign-in service: records what it was called with and answers as told. */
function recorder(result: Result = { error: null, signedIn: true }) {
  const calls: [string, string][] = [];
  return { calls, call: async (email: string, password: string) => (calls.push([email, password]), result) };
}

describe("passwordSignIn: email and password, no link and no code (Manish, 2026-11-23)", () => {
  it("signs in with the trimmed address and the password exactly as typed", async () => {
    const r = recorder();
    expect(await passwordSignIn({ email: "  pat@acme.io ", password: " two words " }, r.call)).toEqual({ status: "done" });
    expect(r.calls).toEqual([["pat@acme.io", " two words "]]);
  });

  it("rejects a bad address or an empty password without asking the service", async () => {
    const r = recorder();
    expect(await passwordSignIn({ email: "pat@", password: "long enough" }, r.call)).toEqual({ status: "error", message: "Enter a valid email address." });
    expect(await passwordSignIn({ email: "pat@acme.io", password: "" }, r.call)).toEqual({ status: "error", message: "Enter your password." });
    expect(r.calls).toEqual([]);
  });

  it("does not turn away an existing short password: only the service knows if it is right", async () => {
    const r = recorder();
    expect((await passwordSignIn({ email: "pat@acme.io", password: "short" }, r.call)).status).toBe("done");
  });

  it("shows the plain message for a wrong password", async () => {
    const r = recorder({ error: { code: "invalid_credentials", status: 400 } });
    const state = await passwordSignIn({ email: "pat@acme.io", password: "wrong-one" }, r.call);
    expect(state.status).toBe("error");
    expect(state.message).toMatch(/do not match/);
  });

  it("gives up with a message when the service never answers", async () => {
    const never = () => new Promise<Result>(() => {});
    const state = await passwordSignIn({ email: "pat@acme.io", password: "long enough" }, never, { timeoutMs: 20 });
    expect(state).toEqual({ status: "error", message: "This is taking too long. Check your connection and try again." });
  });

  it("turns a thrown call into the plain message", async () => {
    const boom = async () => {
      throw new Error("fetch failed");
    };
    expect(await passwordSignIn({ email: "pat@acme.io", password: "long enough" }, boom)).toEqual({ status: "error", message: "We could not sign you in. Try again in a minute." });
  });

  it("reports each failure to the log hook with its kind and code, never the address or the password", async () => {
    const seen: unknown[] = [];
    const log = (kind: string, detail?: Record<string, unknown>) => void seen.push([kind, detail]);
    await passwordSignIn({ email: "pat@acme.io", password: "hunter2-hunter2" }, async () => ({ error: { code: "invalid_credentials", status: 400 } }), { log });
    await passwordSignIn({ email: "pat@acme.io", password: "hunter2-hunter2" }, () => new Promise(() => {}), { timeoutMs: 10, log });
    expect(seen).toEqual([
      ["refused", { code: "invalid_credentials", status: 400 }],
      ["timeout", undefined],
    ]);
    expect(JSON.stringify(seen)).not.toContain("pat@acme.io");
    expect(JSON.stringify(seen)).not.toContain("hunter2");
  });
});

describe("passwordSignUp: a new account is signed in at once, with no email to wait for", () => {
  it("creates the account and is done when the service signs the user in", async () => {
    const r = recorder({ error: null, signedIn: true });
    expect(await passwordSignUp({ email: " pat@acme.io", password: "long enough" }, r.call)).toEqual({ status: "done" });
    expect(r.calls).toEqual([["pat@acme.io", "long enough"]]);
  });

  it("asks for at least 8 characters, and at most 72, before asking the service", async () => {
    const r = recorder();
    expect(await passwordSignUp({ email: "pat@acme.io", password: "1234567" }, r.call)).toEqual({ status: "error", message: "Use at least 8 characters for your password." });
    expect(await passwordSignUp({ email: "pat@acme.io", password: "x".repeat(73) }, r.call)).toEqual({ status: "error", message: "Use at most 72 characters for your password." });
    expect(r.calls).toEqual([]);
  });

  it("asks before making an account on a mistyped mail provider, and makes nothing", async () => {
    const r = recorder();
    const state = await passwordSignUp({ email: "mini@gmai.com", password: "long enough" }, r.call);
    expect(state).toMatchObject({ status: "confirm", typed: "mini@gmai.com", suggested: "mini@gmail.com" });
    expect(r.calls).toEqual([]);
  });

  it("makes the account on exactly the address the user confirmed, either one", async () => {
    const a = recorder();
    expect((await passwordSignUp({ email: "mini@gmail.com", password: "long enough", confirmed: true }, a.call)).status).toBe("done");
    const b = recorder();
    expect((await passwordSignUp({ email: "mini@gmai.com", password: "long enough", confirmed: true }, b.call)).status).toBe("done");
    expect([a.calls[0]![0], b.calls[0]![0]]).toEqual(["mini@gmail.com", "mini@gmai.com"]);
  });

  it("says to check the inbox when the service wants the address confirmed first", async () => {
    const r = recorder({ error: null, signedIn: false });
    const state = await passwordSignUp({ email: "pat@acme.io", password: "long enough" }, r.call);
    expect(state.status).toBe("sent");
    expect(state.message).toMatch(/Check pat@acme\.io/);
    expect(state.message).toMatch(/sign in instead/);
  });

  it("sends an address that already has an account to sign in", async () => {
    const r = recorder({ error: { code: "user_already_exists", status: 422 } });
    expect(await passwordSignUp({ email: "pat@acme.io", password: "long enough" }, r.call)).toEqual({ status: "error", message: "This email already has an account. Sign in instead." });
  });
});

describe("requestPasswordReset: the one email left in sign-in", () => {
  it("sends to the trimmed address and never says whether an account exists", async () => {
    const sent: string[] = [];
    const state = await requestPasswordReset({ email: " pat@acme.io " }, async (email) => (sent.push(email), { error: null }));
    expect(state).toEqual({ status: "sent", message: "If pat@acme.io has an account, an email with a link to set a new password is on its way." });
    expect(sent).toEqual(["pat@acme.io"]);
  });

  it("rejects text that is not an address without sending", async () => {
    const sent: string[] = [];
    expect(await requestPasswordReset({ email: "pat" }, async (email) => (sent.push(email), { error: null }))).toEqual({ status: "error", message: "Enter a valid email address." });
    expect(sent).toEqual([]);
  });

  it("explains the hourly email limit instead of a generic failure", async () => {
    const state = await requestPasswordReset({ email: "pat@acme.io" }, async () => ({ error: { code: "over_email_send_rate_limit", status: 429 } }));
    expect(state.status).toBe("error");
    expect(state.message).toMatch(/Too many emails/);
  });
});

describe("setNewPassword: after the reset link", () => {
  it("saves a password of 8 characters or more", async () => {
    const saved: string[] = [];
    expect(await setNewPassword({ password: "long enough" }, async (p) => (saved.push(p), { error: null }))).toEqual({ status: "done" });
    expect(saved).toEqual(["long enough"]);
  });

  it("asks for at least 8 characters before asking the service", async () => {
    const saved: string[] = [];
    expect(await setNewPassword({ password: "short" }, async (p) => (saved.push(p), { error: null }))).toEqual({ status: "error", message: "Use at least 8 characters for your password." });
    expect(saved).toEqual([]);
  });

  it("says to ask for a new link when the session from the link is gone", async () => {
    const state = await setNewPassword({ password: "long enough" }, async () => ({ error: { code: "session_not_found", status: 403 } }));
    expect(state.status).toBe("error");
    expect(state.message).toMatch(/new link/);
  });
});
