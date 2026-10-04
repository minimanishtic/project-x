import { serverEnv } from "@app/core/env";
import { createServiceClient } from "@app/integrations/db";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  const db = createServiceClient(serverEnv());
  const [users, campaigns, waiting] = await Promise.all([
    db.from("profiles").select("id", { count: "exact", head: true }),
    db.from("campaigns").select("id", { count: "exact", head: true }),
    db.from("gates").select("id", { count: "exact", head: true }).eq("status", "waiting"),
  ]);
  const stats = [
    ["Users", users.count ?? 0],
    ["Campaigns", campaigns.count ?? 0],
    ["Gates waiting", waiting.count ?? 0],
  ] as const;
  return (
    <main>
      <h1 className="text-2xl font-semibold">Overview</h1>
      <dl className="mt-6 grid grid-cols-3 gap-4">
        {stats.map(([k, v]) => (
          <div key={k} className="rounded border border-neutral-200 p-4">
            <dt className="text-sm text-neutral-600">{k}</dt>
            <dd className="text-2xl font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
    </main>
  );
}
