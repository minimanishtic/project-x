import { redirect } from "next/navigation";
import { PRODUCT_NAME } from "@app/core/config";
import { serverEnv } from "@app/core/env";
import { engineLanes, loadBundledEngine } from "@app/engines";
import { LAUNCH_FUNCTION } from "@app/schemas";
import type { CanonicalCv, Preferences } from "@app/schemas";
import { AutoRefresh } from "@/components/client";
import { Card, PageTitle } from "@/components/ui";
import { adminDb } from "@/lib/admin-db";
import { requireUser } from "@/lib/auth";
import { hasActiveSubscription } from "@/lib/billing";
import { currentCampaign } from "@/lib/data";
import { TimezoneCapture } from "../app/settings/settings-client";
import { CvEditor, CvUpload, PayButton, PreferencesForm, StartButton, Waitlist } from "./onboarding-steps";
import { found, must } from "@app/integrations/db";

export const dynamic = "force-dynamic";

export default async function Onboarding() {
  const user = await requireUser("/onboarding");
  const db = adminDb();
  if (await currentCampaign(db, user.id)) redirect("/app");
  const p = found(await db.from("profiles").select("cv_status, cv_error, cv_json, function, preferences_json, timezone").eq("user_id", user.id).single(), "profiles read");
  const cv = p?.cv_json as CanonicalCv | null;
  const prefs = (p?.preferences_json ?? null) as Partial<Preferences> | null;
  const hasPrefs = !!prefs?.target_markets?.length;
  const paid = await hasActiveSubscription(db, user.id);
  // Audit W1: the user has authorised the payment at Razorpay and the first charge is not confirmed yet. Showing
  // "Subscribe" again here is how a second subscription was started.
  const subRow = must(await db.from("subscriptions").select("provider_status").eq("user_id", user.id).maybeSingle(), "subscriptions read");
  const confirming = !paid && subRow?.provider_status === "authenticated";
  const env = serverEnv();
  const localTest = env.APP_ENV === "local" && !env.RAZORPAY_KEY_ID;
  // One function is offered at launch (D143), so there is no picker; its lanes come from the engine (C3).
  const fn = LAUNCH_FUNCTION;
  const lanes = engineLanes(loadBundledEngine(fn).config);

  return (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <PageTitle title="Set up your search" sub="Four short steps. You can change your preferences later." />

      <Card>
        <h2 className="font-semibold">1. Subscription</h2>
        {paid ? (
          <p className="mt-2 text-sm text-green-800">Active. Cancel anytime from settings.</p>
        ) : confirming ? (
          <AutoRefresh>
            <p className="mt-2 text-sm text-blue-800">Payment received. We are confirming it with the payment provider. This page updates on its own, usually within a few minutes. You do not need to pay again.</p>
          </AutoRefresh>
        ) : (
          <div className="mt-3"><PayButton localTest={localTest} /></div>
        )}
        <p className="mt-2 text-xs text-neutral-500">$99 a month. We do not guarantee interviews or job offers.</p>
      </Card>

      {paid && (
        <Card>
          <h2 className="font-semibold">2. Your CV</h2>
          {p?.cv_status === "parsing" && (
            <AutoRefresh>
              <p className="mt-2 text-sm text-blue-800">Running: reading your CV. This takes under a minute.</p>
            </AutoRefresh>
          )}
          {p?.cv_status === "failed" && <p className="mt-2 text-sm text-red-700">{p.cv_error}</p>}
          {(!cv || p?.cv_status === "failed") && p?.cv_status !== "parsing" && <div className="mt-3"><CvUpload /></div>}
          {cv && p?.cv_status === "parsed" && (
            <div className="mt-3 text-sm">
              <p className="font-medium">{cv.name}{cv.headline ? `, ${cv.headline}` : ""}</p>
              <ul className="mt-2 space-y-2">
                {cv.roles.map((r) => (
                  <li key={r.id}>
                    <span className="font-medium">{r.title}, {r.employer}</span> <span className="text-neutral-500">{r.start} to {r.end}</span>
                    <ul className="list-disc pl-5 text-neutral-700">{r.bullets.map((b) => <li key={b.id}>{b.text}</li>)}</ul>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-neutral-600">This is what we will work from. Fix anything we read wrong, or upload a new file.</p>
              <div className="mt-2 flex flex-wrap gap-3"><CvEditor headline={cv.headline} roles={cv.roles} /></div>
              <div className="mt-2"><CvUpload /></div>
            </div>
          )}
        </Card>
      )}

      {paid && cv && (
        <Card>
          <h2 className="font-semibold">3. Function and preferences</h2>
          <p className="mt-1 text-sm text-neutral-600">Function: product marketing and demand generation, US B2B SaaS.</p>
          <div className="mt-1"><Waitlist /></div>
          <div className="mt-3"><PreferencesForm initial={prefs} fn={fn} lanes={lanes} /></div>
        </Card>
      )}

      {paid && cv && hasPrefs && (
        <Card>
          <h2 className="font-semibold">4. Start</h2>
          <p className="mt-1 text-sm text-neutral-700">You will confirm your profile once more, then we start finding companies. {PRODUCT_NAME} never sends outreach. Only you do.</p>
          <div className="mt-3"><StartButton /></div>
        </Card>
      )}
      <TimezoneCapture saved={p?.timezone ?? null} />
    </main>
  );
}
