import { describe, expect, it } from "vitest";
import { LINKEDIN_DEFAULT_NOTE, LINKEDIN_NOTE_MAX_CHARS, connectionNote, noteIncluded, type NoteWording } from "../src/linkedin";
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

describe("connectionNote: the note on an invitation is fixed wording filled in by code (D237)", () => {
  // Manish, 2026-11-21: the only job of the invitation is to be accepted. No claim about the company, no finding, no
  // mention of the brief: who you are, a warm line about the shared field or the company, nothing else.
  const wording: NoteWording = {
    field: "product marketing",
    role_fallback: "product marketer",
    variants: [
      "{sender} here, {role}. I would love to be part of your network, given our shared interest in {field}.",
      "Hi {first_name}, I am {sender}, {role}. We share an interest in {field}, and I would like to connect.",
    ],
    recruiter_variants: ["Hi {first_name}, {sender} here. I work in {field} and follow what {company} is building. I would like to have you in my network."],
  };
  const person = { firstName: "Dana", sender: "Jordan Ellis", title: "Senior Product Marketing Manager", company: "Acme", audience: "lead" as const, seed: "u1:c1" };

  it("fills the wording with the sender, their latest title, the field and the person", () => {
    const rendered = [
      "Jordan Ellis here, a Senior Product Marketing Manager. I would love to be part of your network, given our shared interest in product marketing.",
      "Hi Dana, I am Jordan Ellis, a Senior Product Marketing Manager. We share an interest in product marketing, and I would like to connect.",
    ];
    expect(rendered).toContain(connectionNote(wording, person));
  });

  it("gives the same person the same wording every time, and spreads people across the wordings", () => {
    expect(connectionNote(wording, person)).toBe(connectionNote(wording, person));
    const seen = new Set(Array.from({ length: 24 }, (_, i) => connectionNote(wording, { ...person, seed: `u1:c${i}` }).slice(0, 12)));
    expect(seen.size).toBe(2);
  });

  it("gives a recruiter wording that does not presume a shared field, and names the company", () => {
    expect(connectionNote(wording, { ...person, firstName: "Molly", audience: "recruiter" })).toBe(
      "Hi Molly, Jordan Ellis here. I work in product marketing and follow what Acme is building. I would like to have you in my network.",
    );
    // An engine with no recruiter wording uses the general one.
    const general = connectionNote({ ...wording, recruiter_variants: undefined }, { ...person, audience: "recruiter" });
    expect(general).toMatch(/shared interest|share an interest/);
  });

  it("writes 'an' before a vowel", () => {
    expect(connectionNote(wording, { ...person, title: "Associate Director of Marketing" })).toMatch(/\ban Associate Director of Marketing\b/);
  });

  it("uses the plain role when the latest title is missing, long, or not a plain title", () => {
    for (const title of [null, "", "Senior PMM | ex-Acme | 10x growth", "Product Marketing Lead (contract, 6 months)", "Vice President of Global Product Marketing and Demand Generation Strategy"]) {
      const note = connectionNote(wording, { ...person, title });
      expect(note, String(title)).toMatch(/\ba product marketer\b/);
    }
  });

  it("never passes the free account limit: it tries the other wordings, then the short form", () => {
    const long = { ...person, sender: "Maximiliana Alexandra Fitzgerald-Montgomery", firstName: "Bartholomew-Christopher", company: "International Consolidated Enterprise Software Holdings" };
    for (const audience of ["lead", "recruiter"] as const) {
      const note = connectionNote(wording, { ...long, audience });
      expect([...note].length, note).toBeLessThanOrEqual(LINKEDIN_NOTE_MAX_CHARS.free);
      expect(note).toContain("Maximiliana Alexandra Fitzgerald-Montgomery");
    }
  });

  it("adds nothing of its own: no placeholder left, no number, no word about a brief", () => {
    for (let i = 0; i < 12; i++) {
      const note = connectionNote(wording, { ...person, seed: `s${i}`, audience: i % 2 ? "lead" : "recruiter" });
      expect(note).not.toMatch(/[{}]/);
      expect(note).not.toMatch(/\d/);
      expect(note).not.toMatch(/brief|link|attach|wrote|noticed|homepage|review/i);
    }
  });

  it("has wording of its own for an engine that brings none", () => {
    const note = connectionNote(LINKEDIN_DEFAULT_NOTE, { ...person, title: null });
    expect(note).toContain("Jordan Ellis");
    expect(note).not.toMatch(/[{}]/);
  });
});

describe("noteIncluded: whether an invitation goes out with its note (D237)", () => {
  it("follows the user's own choice when they made one", () => {
    expect(noteIncluded(true, "free")).toBe(true);
    expect(noteIncluded(false, "premium")).toBe(false);
  });

  it("otherwise follows the account: Premium sends the note, a free account does not, and so does an account we have not asked about", () => {
    expect(noteIncluded(null, "premium")).toBe(true);
    expect(noteIncluded(null, "free")).toBe(false);
    expect(noteIncluded(null, null)).toBe(false);
  });
});
