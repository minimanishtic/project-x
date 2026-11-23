import { Check, FileText, ListChecks, Mail, Search, ShieldCheck, Target, UserCheck } from "lucide-react";
import { COMPANIES_PER_CYCLE, PRICE_USD_MONTHLY, PRODUCT_NAME } from "@app/core/config";
import { ButtonLink } from "@/components/blocks";
import { DraftBanner, SiteFooter, SiteHeader } from "@/components/site-header";

const FEATURES = [
  [Target, "Targeted", `${COMPANIES_PER_CYCLE} companies a month, chosen for fit and timing, each with sources.`],
  [FileText, "Proof of work", "A one-page assignment per company on a problem you have solved before."],
  [ShieldCheck, "You stay in control", "Five approval steps. You see and edit everything before it goes out."],
] as const;

/** The five approval steps, in the order the product asks for them. */
const STEPS = [
  [UserCheck, "Confirm your profile", "Upload your CV and say what you are looking for."],
  [ListChecks, "Approve the shortlist", "Keep the companies worth your time. Skip the rest, with a reason."],
  [Search, "Approve the brief", "Read the research and the piece of work drafted for each company. Edit it until it is yours."],
  [FileText, "Approve roles and your CV", "Where a role is open, your CV is tailored to it from your own facts."],
  [Mail, "Approve the messages", "Drafts for the people who hire for your role. You send each one yourself."],
] as const;

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main>
        <section className="mx-auto max-w-5xl px-4 pt-16 pb-20 sm:px-6 sm:pt-24">
          <DraftBanner what="founder copy" />
          <h1 className="max-w-3xl text-4xl font-semibold tracking-tight text-balance sm:text-5xl sm:leading-[1.1]">
            Reach the people who hire for your role, with work that shows you can do it.
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted-foreground">
            {PRODUCT_NAME} picks {COMPANIES_PER_CYCLE} companies a month that fit your experience, researches each one, drafts a
            one-page piece of work on a real problem they have, tailors your CV and writes the outreach. You approve every step.
            Nothing is sent without you.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <ButtonLink href="/signup" size="lg">
              Start
            </ButtonLink>
            <ButtonLink href="/pricing" size="lg" variant="outline">
              ${PRICE_USD_MONTHLY} a month
            </ButtonLink>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
            {["You approve every step", "Nothing is sent without you", "Cancel anytime"].map((t) => (
              <li key={t} className="flex items-center gap-1.5">
                <Check className="size-4 text-done-foreground" aria-hidden />
                {t}
              </li>
            ))}
          </ul>
        </section>

        <section className="border-y border-border bg-card">
          <div className="mx-auto grid max-w-5xl gap-8 px-4 py-14 sm:grid-cols-3 sm:px-6">
            {FEATURES.map(([Icon, title, text]) => (
              <div key={title}>
                <span className="inline-flex size-9 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                  <Icon className="size-4.5" aria-hidden />
                </span>
                <h2 className="mt-4 font-semibold tracking-tight">{title}</h2>
                <p className="mt-2 leading-relaxed text-muted-foreground">{text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight">How it works</h2>
          <p className="mt-2 max-w-2xl leading-relaxed text-muted-foreground">We do the research and the first drafts. You make five decisions, one at each step.</p>
          <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {STEPS.map(([Icon, title, text], i) => (
              <li key={title} className="rounded-xl border border-border bg-card p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-muted-foreground tabular-nums">Step {i + 1}</span>
                  <Icon className="size-4 text-primary" aria-hidden />
                </div>
                <h3 className="mt-3 font-medium tracking-tight">{title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{text}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
