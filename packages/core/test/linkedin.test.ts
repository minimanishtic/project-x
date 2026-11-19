import { describe, expect, it } from "vitest";
import { profileRef } from "../src/linkedin";

describe("profileRef", () => {
  it("gives one key for the same profile whatever form the link takes", () => {
    const key = "linkedin.com/in/dana-reyes";
    expect(profileRef("https://www.linkedin.com/in/Dana-Reyes/")).toBe(key);
    expect(profileRef("http://linkedin.com/in/dana-reyes?trk=people-guest")).toBe(key);
    expect(profileRef("https://uk.linkedin.com/in/dana-reyes/en#about")).toBe(key);
  });

  it("keeps a link it does not recognise as its own key, without query, fragment or trailing slash", () => {
    expect(profileRef(" https://Example.com/People/Dana/?x=1#top ")).toBe("https://example.com/people/dana");
  });
});
