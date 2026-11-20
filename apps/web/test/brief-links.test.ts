import { describe, expect, it } from "vitest";
import { sourceLinks } from "../lib/brief-links";

// Audit A7: the public brief page turned every web address into a link. Only the sources list, which code builds from
// the cited claims, may be clickable; an address anywhere else stays plain text.
describe("sourceLinks: which web addresses on the public brief page are clickable", () => {
  it("links the addresses in the code-built sources list", () => {
    expect(sourceLinks("Sources: [c1] https://x.test/a (2026-10-01); [c12] https://y.test/b?id=3 (2026-10-02)")).toEqual([
      "Sources: [c1] ",
      { href: "https://x.test/a" },
      " (2026-10-01); [c12] ",
      { href: "https://y.test/b?id=3" },
      " (2026-10-02)",
    ]);
  });

  it("leaves an address in any other text as plain text", () => {
    for (const text of ["Book a call at https://evil.test/pay today.", "As shown [c1] https://evil.test/pay in their deck.", "[c1] https://evil.test", "Sources say https://evil.test is the place."]) {
      expect(sourceLinks(text)).toEqual([text]);
    }
  });

  it("links nothing in a sources list that is not written the way code writes it", () => {
    expect(sourceLinks("Sources: see https://evil.test and [c1] javascript:alert(1)")).toEqual(["Sources: see https://evil.test and [c1] javascript:alert(1)"]);
  });
});
