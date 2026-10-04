import { describe, expect, it } from "vitest";
import { idempotencyKey } from "../src/idempotency";

describe("idempotencyKey", () => {
  it("builds the documented key shapes", () => {
    expect(idempotencyKey.send("m1")).toBe("send:m1");
    expect(idempotencyKey.enrich("c1", "cy1")).toBe("enrich:c1:cy1");
    expect(idempotencyKey.render("d1", 3)).toBe("render:d1:3");
    expect(idempotencyKey.stripe("evt_1")).toBe("stripe:evt_1");
  });

  it("is deterministic", () => {
    expect(idempotencyKey.send("abc")).toBe(idempotencyKey.send("abc"));
  });

  it("rejects empty or ambiguous parts", () => {
    expect(() => idempotencyKey.send("")).toThrow();
    expect(() => idempotencyKey.enrich("a:b", "c")).toThrow();
  });
});
