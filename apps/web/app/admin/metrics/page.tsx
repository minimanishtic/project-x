import { adminDb } from "@/lib/admin-db";
import { computeMetrics } from "@/lib/metrics";
import { requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Metrics() {
  // Page-level guard too: a layout check alone can be skipped on client navigation.
  await requireAdmin();
  const m = await computeMetrics(adminDb());
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const rows: [string, string][] = [
    ["Users", String(m.users)],
    ["Activation (Gate 2 within 48 h)", pct(m.activationRate)],
    ["Median hours to first send", m.medianHoursToFirstSend == null ? "n/a" : m.medianHoursToFirstSend.toFixed(1)],
    ["Median minutes per gate", Object.entries(m.medianMinutesPerGate).map(([k, v]) => `${k} ${v?.toFixed(0)}`).join(", ") || "n/a"],
    ["First emails sent", String(m.sends)],
    ["Reply rate", pct(m.replyRate)],
    ["Interviews and offers (self-reported)", String(m.interviews)],
    ["Draft edits", String(m.edits)],
    ["Median critic score (assignments, emails)", m.criticMedianScore == null ? "n/a" : m.criticMedianScore.toFixed(1)],
    ["Active subscriptions", String(m.activeSubscriptions)],
    ["Gross margin per user (last 30 days, live costs)", m.grossMarginPerUserUsd == null ? "n/a" : `$${m.grossMarginPerUserUsd.toFixed(2)}`],
    ["Cancellation reasons", Object.entries(m.cancellationReasons).map(([k, v]) => `${k} ${v}`).join(", ") || "none"],
  ];
  return (
    <main>
      <h1 className="text-2xl font-semibold">Metrics</h1>
      <table className="mt-4 w-full text-sm">
        <tbody>{rows.map(([k, v]) => <tr key={k} className="border-t border-neutral-100"><td className="py-1.5 pr-4 text-neutral-600">{k}</td><td>{v}</td></tr>)}</tbody>
      </table>
    </main>
  );
}
