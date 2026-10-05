import { describe, expect, it } from "vitest";
import { buildMime, messageIdFor, toBase64Url } from "../src/gmail/mime";

describe("MIME builder (4.3, 4.4)", () => {
  it("builds a plain message with base64 UTF-8 body and encoded subject", () => {
    const raw = buildMime({ from: "Asha <asha@example.test>", to: "pat@acme.test", subject: "Idea for Acme’s onboarding", text: "Hi Pat,\nShort note." });
    expect(raw).toContain("To: pat@acme.test\r\n");
    expect(raw).toMatch(/Subject: =\?UTF-8\?B\?.+\?=\r\n/);
    expect(raw).not.toContain("In-Reply-To");
    const body = raw.split("\r\n\r\n")[1]!.replace(/\r\n/g, "");
    expect(Buffer.from(body, "base64").toString("utf8")).toBe("Hi Pat,\nShort note.");
  });

  it("adds thread headers for a follow-up", () => {
    const raw = buildMime({ from: "a@x.test", to: "p@y.test", subject: "Re: Idea", text: "Following up.", inReplyTo: "<m1@mail.gmail.com>" });
    expect(raw).toContain("In-Reply-To: <m1@mail.gmail.com>\r\n");
    expect(raw).toContain("References: <m1@mail.gmail.com>\r\n");
  });

  it("attaches the assignment PDF as multipart/mixed", () => {
    const pdf = new Uint8Array([37, 80, 68, 70, 45]);
    const raw = buildMime({ from: "a@x.test", to: "p@y.test", subject: "Idea", text: "See attached.", attachment: { filename: "Acme \"plan\".pdf", contentType: "application/pdf", data: pdf }, boundary: "B" });
    expect(raw).toContain('Content-Type: multipart/mixed; boundary="B"');
    expect(raw).toContain('Content-Disposition: attachment; filename="Acme plan.pdf"');
    expect(raw).toContain(Buffer.from(pdf).toString("base64"));
    expect(raw.trimEnd().endsWith("--B--")).toBe(true);
  });

  it("sets a stable Message-ID per message row", () => {
    const id = messageIdFor("0b1c", "asha@gmail.com");
    expect(id).toBe("<px.0b1c@gmail.com>");
    expect(buildMime({ from: "a@x.test", to: "p@y.test", subject: "s", text: "t", messageId: id })).toContain(`Message-ID: ${id}\r\n`);
  });

  it("strips header injection attempts", () => {
    const raw = buildMime({ from: "a@x.test", to: "p@y.test", subject: "Hi\r\nBcc: evil@z.test", text: "x" });
    expect(raw).not.toMatch(/^Bcc:/m);
  });

  it("encodes base64url without padding or + and /", () => {
    const s = toBase64Url("subjects??>>");
    expect(s).not.toMatch(/[+/=]/);
  });
});
