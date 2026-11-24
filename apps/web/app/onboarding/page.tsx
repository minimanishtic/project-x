import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Check } from "lucide-react";
import { PRODUCT_NAME } from "@app/core/config";
import { serverEnv } from "@app/core/env";
import { engineLanes, loadBundledEngine } from "@app/engines";
import { LAUNCH_FUNCTION } from "@app/schemas";
import type { CanonicalCv, Preferences } from "@app/schemas";
import { AccountMenu } from "@/components/account-menu";
import { Callout, PageTitle } from "@/components/blocks";
import { Wordmark } from "@/components/brand";
import { AutoRefresh } from "@/components/client";
import { adminDb } from "@/lib/admin-db";
import { requireUser } from "@/lib/auth";
import { hasActiveSubscription } from "@/lib/billing";
import { currentCampaign } from "@/lib/data";
import { setupSteps } from "@/lib/onboarding";
import { cn } from "@/lib/utils";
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

  // The CV is read in the background (FB4, D245): preferences open once the file is uploaded; only Start waits.
  const steps = setupSteps({ paid, cvStatus: p?.cv_status ?? null, hasCv: !!cv, hasPrefs });
  return (
    <div className="min-h-screen">
      <header className="border-b border-border bg-background">
        <div className="mx-auto flex h-14 max-w-2xl items-center justify-between gap-4 px-4 text-sm">
          <Wordmark href="/onboarding" />
          <AccountMenu email={user.email} />
        </div>
      </header>
      <main className="mx-auto max-w-2xl space-y-5 px-4 py-10">
        <PageTitle title="Set up your search" sub="Four short steps. You can change your preferences later." />

        <Step n={1} title="Subscription" state={paid ? "done" : "current"}>
          {paid ? (
            <p className="flex items-center gap-2 text-sm font-medium text-done-foreground">
              <Check className="size-4" aria-hidden />
              Active. Cancel anytime from settings.
            </p>
          ) : confirming ? (
            <AutoRefresh>
              <Callout tone="running" role="status">Payment received. We are confirming it with the payment provider. This page updates on its own, usually within a few minutes. You do not need to pay again.</Callout>
            </AutoRefresh>
          ) : (
            <PayButton localTest={localTest} />
          )}
          <p className="mt-3 text-xs text-muted-foreground">$99 a month. We do not guarantee interviews or job offers.</p>
        </Step>

        <Step n={2} title="Your CV" state={steps.cv.state} locked="After you subscribe.">
          {steps.cv.view === "reading" && (
            <AutoRefresh>
              <Callout tone="running" role="status" title="Uploaded">We are reading your CV in the background. Go on to your preferences below.</Callout>
            </AutoRefresh>
          )}
          {steps.cv.view === "failed" && <Callout tone="failed" role="alert">{p?.cv_error}</Callout>}
          {(steps.cv.view === "upload" || steps.cv.view === "failed") && <div className="mt-3"><CvUpload /></div>}
          {cv && steps.cv.view === "read" && (
            <div className="text-sm">
              {/* Parts the reader could not match to the file were left out; the worker wrote which (lib: trigger/src/cv.ts). */}
              {p?.cv_error && (
                <Callout tone="needs" role="status" className="mb-3">
                  {p.cv_error} If a part matters, upload the file again or try it as a Word (.docx) file.
                </Callout>
              )}
              <div className="rounded-lg border border-border bg-muted/40 p-4">
                <p className="font-medium">{cv.name}{cv.headline ? `, ${cv.headline}` : ""}</p>
                <ul className="mt-3 space-y-3">
                  {cv.roles.map((r) => (
                    <li key={r.id}>
                      <span className="font-medium">{r.title}, {r.employer}</span> <span className="text-muted-foreground">{r.start} to {r.end}</span>
                      <ul className="mt-1 list-disc space-y-1 pl-5 leading-relaxed text-muted-foreground">{r.bullets.map((b) => <li key={b.id}>{b.text}</li>)}</ul>
                    </li>
                  ))}
                </ul>
              </div>
              <p className="mt-3 text-muted-foreground">This is what we will work from. Fix anything we read wrong, or upload a new file.</p>
              <div className="mt-3 flex flex-wrap gap-3"><CvEditor headline={cv.headline} roles={cv.roles} /></div>
              <div className="mt-3"><CvUpload /></div>
            </div>
          )}
        </Step>

        <Step n={3} title="Function and preferences" state={steps.preferences.state} locked={steps.preferences.locked}>
          <p className="text-sm text-muted-foreground">Function: product marketing and demand generation, US B2B SaaS.</p>
          <div className="mt-2"><Waitlist /></div>
          <div className="mt-5 border-t border-border pt-5"><PreferencesForm initial={prefs} fn={fn} lanes={lanes} /></div>
        </Step>

        <Step n={4} title="Start" state={steps.start.state} locked={steps.start.locked}>
          <p className="text-sm leading-relaxed text-muted-foreground">You will confirm your profile once more, then we start finding companies. {PRODUCT_NAME} never sends outreach. Only you do.</p>
          <div className="mt-4"><StartButton /></div>
        </Step>
        <TimezoneCapture saved={p?.timezone ?? null} />
      </main>
    </div>
  );
}

/**
 * One of the four setup steps. A step that cannot be done yet is shown dimmed with what it waits for, so the whole
 * path is visible from the start; its contents are not rendered.
 */
function Step({ n, title, state, locked, children }: { n: number; title: string; state: "done" | "current" | "locked"; locked?: string; children: ReactNode }) {
  return (
    <section aria-label={`Step ${n}: ${title}`} className={cn("rounded-xl border border-border bg-card p-5 shadow-xs sm:p-6", state === "locked" && "bg-card/50 shadow-none")}>
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className={cn(
            "inline-flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
            state === "done" && "bg-done text-done-foreground",
            state === "current" && "bg-primary text-primary-foreground",
            state === "locked" && "bg-muted text-muted-foreground",
          )}
        >
          {state === "done" ? <Check className="size-4" /> : n}
        </span>
        <h2 className={cn("font-semibold tracking-tight", state === "locked" && "text-muted-foreground")}>{title}</h2>
        {state === "locked" && locked && <span className="ml-auto text-xs text-muted-foreground">{locked}</span>}
      </div>
      {state !== "locked" && <div className="mt-4">{children}</div>}
    </section>
  );
}
