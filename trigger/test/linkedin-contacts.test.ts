import { describe, expect, it } from "vitest";
import { ScriptedLlm } from "@app/agents";
import { loadEngine } from "@app/engines";
import { contactSourceFor, mapLinkedInContacts, type LinkedInPerson } from "../src/stages/linkedin-contacts";

const pmm = loadEngine("pmm").config; // contact_mix: one lead plus the recruiter (D119)
const product = loadEngine("product").config; // contact_mix: any
const call = { userId: "u", campaignId: "c", step: "stakeholders" };
const now = new Date("2026-11-20T00:00:00Z");
const fresh = { lastTouchedAt: null, usersThisWeek: 0 };
const company = { name: "Acme", size: "201-500", stage: "series_b" as const };
const person = (slug: string, name: string, title: string | null): LinkedInPerson => ({ id: `id-${slug}`, ref: `linkedin.com/in/${slug}`, name, title, linkedin_url: `https://www.linkedin.com/in/${slug}` });
const head = person("dana", "Dana Reyes", "Head of Product Marketing");
const director = person("omar", "Omar Haddad", "Director, Product Marketing");
const vp = person("lee", "Lee Park", "VP Marketing");
const recruiter = person("rita", "Rita Cole", "Senior Recruiter");
const engineer = person("sam", "Sam Lee", null);
const people = [vp, head, director, recruiter, engineer];

const ranked = (...rows: [LinkedInPerson, string][]) => new ScriptedLlm({ A11: [{ ranked: rows.map(([p, map_title]) => ({ apollo_id: p.ref, map_title, reason: "r" })) }] });
const pmmRanking = () => ranked([head, "Head of Product Marketing"], [director, "Director of Product Marketing"], [vp, "VP Marketing"], [recruiter, "Recruiter"]);
const open = { touches: async () => fresh, suppressed: async () => false };
const input = { company, lanes: ["product_marketing"], people, cycleContactsRemaining: 30, now };

describe("LinkedIn contacts stage (D211)", () => {
  it("PMM: writes to the top lead and the recruiter, and lists the other people with links only", async () => {
    const llm = pmmRanking();
    const r = await mapLinkedInContacts({ llm, engine: pmm, call }, open, input);
    expect(r.contacts.map((c) => [c.name, c.map_title])).toEqual([["Dana Reyes", "Head of Product Marketing"], ["Rita Cole", "Recruiter"]]);
    expect(r.contacts[0]).toMatchObject({ id: "id-dana", linkedin_url: "https://www.linkedin.com/in/dana", priority: 1 });
    expect(r.others.map((p) => p.name)).toEqual(["Lee Park", "Omar Haddad", "Sam Lee"]);
    expect(r.noContactAvailable).toBe(false);
    // The model sees a first name and a title per person, never a full name or a link.
    expect(llm.requests[0]!.user).toContain('"first_name":"Dana"');
    expect(llm.requests[0]!.user).not.toContain("Reyes");
    expect(llm.requests[0]!.user).not.toContain("https://");
  });

  it("moves to the next lead when the top one is on the do-not-contact list or was contacted in the last 30 days", async () => {
    const suppressed = await mapLinkedInContacts({ llm: pmmRanking(), engine: pmm, call }, { ...open, suppressed: async (ref) => ref === head.ref }, input);
    expect(suppressed.contacts.map((c) => c.name)).toEqual(["Omar Haddad", "Rita Cole"]);
    expect(suppressed.blocked).toEqual([{ ref: head.ref, reason: "on the suppression list" }]);
    // A person we may not contact is not offered as a link either.
    expect(suppressed.others.map((p) => p.name)).toEqual(["Lee Park", "Sam Lee"]);

    const recent = { lastTouchedAt: "2026-11-10T00:00:00Z", usersThisWeek: 1 };
    const cooled = await mapLinkedInContacts({ llm: pmmRanking(), engine: pmm, call }, { ...open, touches: async (ref) => (ref === head.ref ? recent : fresh) }, input);
    expect(cooled.contacts.map((c) => c.name)).toEqual(["Omar Haddad", "Rita Cole"]);
    expect(cooled.blocked[0]).toMatchObject({ ref: head.ref, reason: "contacted by a user in the last 30 days" });
  });

  it("an engine without the lead-plus-recruiter rule takes the top people up to the cap of 2", async () => {
    const llm = ranked([vp, "VP Product"], [head, "Head of Product"], [director, "Group Product Manager"]);
    const r = await mapLinkedInContacts({ llm, engine: product, call }, open, { ...input, lanes: undefined });
    expect(r.contacts.map((c) => c.name)).toEqual(["Lee Park", "Dana Reyes"]);
  });

  it("reports no contact available, without a model call, when no people were found or the cycle cap is used up", async () => {
    const llm = pmmRanking();
    expect(await mapLinkedInContacts({ llm, engine: pmm, call }, open, { ...input, people: [] })).toMatchObject({ contacts: [], others: [], noContactAvailable: true });
    expect(await mapLinkedInContacts({ llm, engine: pmm, call }, open, { ...input, cycleContactsRemaining: 0 })).toMatchObject({ contacts: [], noContactAvailable: true });
    expect(llm.requests).toHaveLength(0);
  });

  it("gives a contact with no title on LinkedIn the role it was matched to", async () => {
    const r = await mapLinkedInContacts({ llm: ranked([engineer, "Head of Product Marketing"]), engine: pmm, call }, open, input);
    expect(r.contacts[0]).toMatchObject({ name: "Sam Lee", title: "Head of Product Marketing" });
  });
});

describe("no one holds a lead role by title: the most senior marketing or product person is the lead (D215)", () => {
  const mia = person("mia", "Mia Chen", "Marketing at Acme");
  const sam = person("sam2", "Sam Ortiz", "Senior Marketing Manager @ Acme | ex-HubSpot");
  const pat = person("pat", "Pat Lund", "Head of Product @ Acme | ex-EY | CPA");
  const cam = person("cam", "Cam Roy", "Community Lead @ Acme");
  const tess = person("tess", "Tess Wu", "Product Recruiter");
  const onlyRecruiter = () => ranked([recruiter, "Recruiter"]);
  const run = (people: LinkedInPerson[], engine = pmm, llm = onlyRecruiter()) => mapLinkedInContacts({ llm, engine, call }, open, { ...input, people });

  it("picks the most senior marketing person, keeps their real headline, and still adds the recruiter", async () => {
    const r = await run([mia, sam, pat, cam, recruiter]);
    expect(r.contacts.map((c) => [c.name, c.title])).toEqual([["Sam Ortiz", "Senior Marketing Manager @ Acme | ex-HubSpot"], ["Rita Cole", "Senior Recruiter"]]);
    expect(r.contacts[0]).toMatchObject({ map_title: "Head of Product Marketing", priority: 1 });
    expect(r.contacts[0]!.reason).toMatch(/most senior marketing person/);
    expect(r.others.map((p) => p.name)).toEqual(["Mia Chen", "Pat Lund", "Cam Roy"]);
  });

  it("falls to the most senior product person when no one is in marketing", async () => {
    const r = await run([pat, cam, recruiter]);
    expect(r.contacts.map((c) => c.name)).toEqual(["Pat Lund", "Rita Cole"]);
    expect(r.contacts[0]).toMatchObject({ title: "Head of Product @ Acme | ex-EY | CPA", map_title: "Director of Product Management" });
    expect(r.contacts[0]!.reason).toMatch(/most senior product person/);
  });

  it("never treats a recruiter as the lead, and leaves the lead empty when no one fits", async () => {
    const r = await run([tess, cam, recruiter]);
    expect(r.contacts.map((c) => c.name)).toEqual(["Rita Cole"]);
  });

  it("does not replace a lead the model matched by title", async () => {
    const r = await run([mia, head, recruiter], pmm, ranked([head, "Head of Product Marketing"], [recruiter, "Recruiter"]));
    expect(r.contacts.map((c) => c.name)).toEqual(["Dana Reyes", "Rita Cole"]);
  });

  it("applies the do-not-contact list and the 30-day rule to the fallback lead too", async () => {
    const r = await mapLinkedInContacts({ llm: onlyRecruiter(), engine: pmm, call }, { ...open, suppressed: async (ref) => ref === sam.ref }, { ...input, people: [mia, sam, recruiter] });
    expect(r.contacts.map((c) => c.name)).toEqual(["Rita Cole"]);
    expect(r.blocked).toEqual([{ ref: sam.ref, reason: "on the suppression list" }]);
  });

  it("an engine without the setting has no fallback", async () => {
    const r = await run([mia, pat], product, ranked());
    expect(r.contacts).toEqual([]);
    expect(r.noContactAvailable).toBe(true);
  });
});

describe("contact source setting (D208)", () => {
  it("is LinkedIn unless CONTACTS_SOURCE says apollo; demo mode keeps the Apollo stub", () => {
    expect(contactSourceFor(undefined, false)).toBe("linkedin");
    expect(contactSourceFor("linkedin", false)).toBe("linkedin");
    expect(contactSourceFor("apollo", false)).toBe("apollo");
    expect(contactSourceFor("Apollo ", false)).toBe("apollo");
    expect(contactSourceFor("something else", false)).toBe("linkedin");
    expect(contactSourceFor(undefined, true)).toBe("apollo");
  });
});
