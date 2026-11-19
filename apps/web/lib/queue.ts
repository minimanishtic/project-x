// Review queue on /app (D165): everything waiting for the user in one list, oldest first, with how long it has waited.
const LINK: Record<string, (uc: string | null) => string> = {
  g2: () => "/app/shortlist",
  g3: (uc) => `/app/company/${uc}`,
  g4: (uc) => `/app/company/${uc}/roles`,
  g5: (uc) => `/app/company/${uc}/outreach`,
};
const LABEL: Record<string, string> = { g2: "Review your shortlist", g3: "Review a brief", g4: "Approve roles and a CV", g5: "Approve messages" };

export interface QueueItem { id: string; href: string; label: string; company: string | null; waited: string; overdue: boolean }

export function waitedFor(since: string, now: Date): string {
  const h = Math.max(0, Math.floor((now.getTime() - Date.parse(since)) / 3_600_000));
  if (h < 1) return "under an hour";
  if (h < 24) return h === 1 ? "1 hour" : `${h} hours`;
  const d = Math.floor(h / 24);
  return d === 1 ? "1 day" : `${d} days`;
}

/** Gates the user can act on (ready, not held, not Gate 1), oldest first. */
export function reviewQueue(
  gates: { id: string; kind: string; user_company_id: string | null; created_at: string; ready_at: string | null }[],
  names: Map<string, string>,
  now: Date,
): QueueItem[] {
  return gates
    .filter((g) => g.ready_at && LINK[g.kind])
    .sort((a, b) => Date.parse(a.ready_at!) - Date.parse(b.ready_at!))
    .map((g) => ({
      id: g.id,
      href: LINK[g.kind]!(g.user_company_id),
      label: LABEL[g.kind]!,
      company: g.user_company_id ? (names.get(g.user_company_id) ?? null) : null,
      waited: waitedFor(g.ready_at!, now),
      overdue: now.getTime() - Date.parse(g.ready_at!) > 24 * 3_600_000,
    }));
}
