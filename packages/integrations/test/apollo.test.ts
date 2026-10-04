import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { FixtureStore, MemoryLedger } from "../src/base";
import { ApolloAdapter } from "../src/apollo";

const ctx = { userId: "u", campaignId: "c", step: "apollo" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
async function rt() {
  return { mode: "off" as const, fixtures: new FixtureStore(await mkdtemp(join(tmpdir(), "ap-"))), ledger: new MemoryLedger(), retry: { sleep: async () => {}, random: () => 0 } };
}

describe("ApolloAdapter", () => {
  it("searches people for free with the documented params and header", async () => {
    const f = vi.fn().mockResolvedValue(json({ people: [{ id: "a1", first_name: "Ann", title: "VP Product" }] }));
    const r = await rt();
    const res = await new ApolloAdapter(r, "k", 0.03, f).searchPeople({ domain: "acme.test", titles: ["VP Product"] }, ctx);
    expect(res).toEqual([{ apollo_id: "a1", first_name: "Ann", title: "VP Product" }]);
    expect(f.mock.calls[0]![0]).toBe("https://api.apollo.io/api/v1/mixed_people/api_search");
    expect(f.mock.calls[0]![1].headers["x-api-key"]).toBe("k");
    expect(JSON.parse(f.mock.calls[0]![1].body)).toMatchObject({ person_titles: ["VP Product"], q_organization_domains_list: ["acme.test"] });
    expect(r.ledger.entries[0]!.costUsd).toBe(0);
  });

  it("enriches in batches of 10, keeps only work emails, logs credits", async () => {
    const f = vi.fn().mockImplementation(async (_u: string, init: { body: string }) => {
      const ids = JSON.parse(init.body).details.map((d: { id: string }) => d.id);
      expect(JSON.parse(init.body).reveal_personal_emails).toBe(false);
      return json({ matches: ids.map((id: string) => ({ id, name: id, title: "VP", email: `${id}@acme.test`, email_status: "verified" })), credits_consumed: ids.length });
    });
    const r = await rt();
    const out = await new ApolloAdapter(r, "k", 0.03, f).enrich(Array.from({ length: 12 }, (_, i) => `p${i}`), ctx);
    expect(out).toHaveLength(12);
    expect(f).toHaveBeenCalledTimes(2);
    expect(r.ledger.total({ vendor: "apollo" })).toBeCloseTo(0.36);
  });

  it("treats no credits as terminal (enrichment pauses)", async () => {
    await expect(new ApolloAdapter(await rt(), "k", 0.03, vi.fn().mockResolvedValue(json({}, 402))).enrich(["p1"], ctx)).rejects.toMatchObject({ errorClass: "terminal" });
  });
});
