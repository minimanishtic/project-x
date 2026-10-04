import { requireUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function AppHome() {
  const user = await requireUser("/app");
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-2xl font-semibold">Your search</h1>
      <p className="mt-2 text-neutral-700">Signed in as {user.email}. Onboarding opens here in Phase 2.</p>
    </main>
  );
}
