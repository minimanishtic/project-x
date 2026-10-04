// Apollo adapter (SPEC 13, BUILD_PLAN 1.12). Docs (accessed 2026-10-04):
//   People API Search: POST https://api.apollo.io/api/v1/mixed_people/api_search  (0 credits, no emails)
//     https://docs.apollo.io/reference/people-api-search
//   Bulk People Enrichment: POST https://api.apollo.io/api/v1/people/bulk_match  (up to 10 per call, credits per person)
//     https://docs.apollo.io/reference/bulk-people-enrichment
// Auth header: x-api-key. We never send or store LinkedIn URLs (D15) and never request personal emails or phones.
import { z } from "zod";
import { callVendor, type AdapterRuntime, type CallContext } from "../base/call";
import { classifyHttpStatus, VendorError } from "../base/errors";
import type { Fetch } from "../jobs/ats";

const BASE = "https://api.apollo.io/api/v1";

export interface ApolloPerson {
  apollo_id: string;
  first_name: string;
  title: string | null;
}

export interface EnrichedContact {
  apollo_id: string;
  name: string;
  title: string;
  email: string | null;
  email_status: "verified" | "unverified" | "unavailable";
}

const SearchRes = z.object({
  people: z.array(z.object({ id: z.string(), first_name: z.string().nullish(), title: z.string().nullish() })).default([]),
});
const BulkRes = z.object({
  matches: z
    .array(
      z
        .object({
          id: z.string().nullish(),
          first_name: z.string().nullish(),
          last_name: z.string().nullish(),
          name: z.string().nullish(),
          title: z.string().nullish(),
          email: z.string().nullish(),
          email_status: z.string().nullish(),
        })
        .nullable(),
    )
    .default([]),
  credits_consumed: z.number().nullish(),
});

export class ApolloAdapter {
  constructor(
    private readonly rt: AdapterRuntime,
    private readonly apiKey: string | undefined, // NEEDS-KEY: APOLLO_API_KEY
    /** USD per Apollo credit for the ledger. Depends on Manish's plan (not verified). */
    private readonly usdPerCredit: number,
    private readonly fetchImpl: Fetch = fetch,
  ) {}

  async searchPeople(q: { domain: string; titles: string[]; perPage?: number }, ctx: CallContext): Promise<ApolloPerson[]> {
    return callVendor(this.rt, {
      vendor: "apollo",
      operation: "people_search",
      request: q,
      ctx,
      requiredKey: { name: "APOLLO_API_KEY", value: this.apiKey },
      live: async () => {
        const body = { person_titles: q.titles, q_organization_domains_list: [q.domain], page: 1, per_page: q.perPage ?? 25 };
        const res = SearchRes.parse(await this.post("/mixed_people/api_search", body));
        const people = res.people.map((p) => ({ apollo_id: p.id, first_name: p.first_name ?? "", title: p.title ?? null }));
        return { result: people, units: 0, costUsd: 0 };
      },
    });
  }

  /** Enriches up to 10 people per call. Only work emails; personal emails stay off (reveal_personal_emails false). */
  async enrich(ids: string[], ctx: CallContext): Promise<EnrichedContact[]> {
    const out: EnrichedContact[] = [];
    for (let i = 0; i < ids.length; i += 10) {
      const batch = ids.slice(i, i + 10);
      out.push(
        ...(await callVendor(this.rt, {
          vendor: "apollo",
          operation: "bulk_match",
          request: { ids: batch },
          ctx,
          requiredKey: { name: "APOLLO_API_KEY", value: this.apiKey },
          live: async () => {
            const res = BulkRes.parse(
              await this.post("/people/bulk_match", { details: batch.map((id) => ({ id })), reveal_personal_emails: false, reveal_phone_number: false }),
            );
            const contacts = res.matches
              .filter((m): m is NonNullable<typeof m> => !!m && !!m.id)
              .map((m) => ({
                apollo_id: m.id!,
                name: m.name ?? [m.first_name, m.last_name].filter(Boolean).join(" "),
                title: m.title ?? "",
                email: m.email ?? null,
                email_status: (m.email_status === "verified" ? "verified" : m.email ? "unverified" : "unavailable") as EnrichedContact["email_status"],
              }));
            const credits = res.credits_consumed ?? contacts.length;
            return { result: contacts, units: credits, costUsd: credits * this.usdPerCredit };
          },
        })),
      );
    }
    return out;
  }

  private async post(path: string, body: unknown): Promise<unknown> {
    let res: Response;
    try {
      res = await this.fetchImpl(`${BASE}${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": this.apiKey ?? "", "cache-control": "no-cache" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(30_000),
      });
    } catch (e) {
      throw new VendorError(`apollo request failed: ${e instanceof Error ? e.message : e}`, "apollo", "retryable");
    }
    if (res.status === 402 || res.status === 403) {
      // No credits or plan without API access: terminal; the enrichment queue pauses and admin is alerted (SPEC 13).
      throw new VendorError(`apollo HTTP ${res.status}: credits or plan`, "apollo", "terminal", res.status);
    }
    if (!res.ok) throw new VendorError(`apollo HTTP ${res.status}`, "apollo", classifyHttpStatus(res.status), res.status);
    return res.json();
  }
}
