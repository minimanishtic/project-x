import { describe, expect, it } from "vitest";
import { describeKey } from "../src/key-shape";

describe("describeKey: what a secret looks like, without showing it", () => {
  it("passes a well-formed key and reports only its length and expected prefix", () => {
    const d = describeKey("sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789", "sk-ant-");
    expect(d).toEqual({ ok: true, detail: "49 characters, starts with sk-ant-" });
    expect(d.detail).not.toContain("abcdef");
  });

  it("fails an empty value", () => {
    expect(describeKey(undefined, "sk-ant-")).toEqual({ ok: false, detail: "empty" });
    expect(describeKey("", "sk-ant-")).toEqual({ ok: false, detail: "empty" });
  });

  it("flags spaces, line breaks and quotes around the value", () => {
    expect(describeKey(" sk-ant-api03-abc\n", "sk-ant-")).toEqual({ ok: false, detail: "18 characters, has spaces or line breaks around or inside it" });
    expect(describeKey('"sk-ant-api03-abc"', "sk-ant-")).toEqual({ ok: false, detail: "18 characters, is wrapped in quotes" });
  });

  it("names the vendor when another vendor's key was pasted in, and never prints the value", () => {
    expect(describeKey("apify_api_AbCdEfGh1234", "sk-ant-")).toEqual({ ok: false, detail: "22 characters, does not start with sk-ant-; it looks like an Apify token" });
    const other = describeKey("totally-unknown-secret-value", "sk-ant-");
    expect(other).toEqual({ ok: false, detail: "28 characters, does not start with sk-ant-" });
    expect(other.detail).not.toContain("unknown");
  });
});
