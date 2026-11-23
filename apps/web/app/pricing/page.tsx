import { Check } from "lucide-react";
import { COMPANIES_PER_CYCLE, PRICE_USD_MONTHLY } from "@app/core/config";
import { ButtonLink } from "@/components/blocks";
import { DraftBanner, SiteFooter, SiteHeader } from "@/components/site-header";

export default function PricingPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
        <DraftBanner what="founder copy" />
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Pricing</h1>
        <div className="mt-8 rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <p className="text-5xl font-semibold tracking-tight">
            ${PRICE_USD_MONTHLY}
            <span className="text-base font-normal tracking-normal text-muted-foreground"> per month, billed in USD</span>
          </p>
          <ul className="mt-8 space-y-3">
            {[
              `${COMPANIES_PER_CYCLE} researched companies per month`,
              "A proof-of-work brief for each approved company",
              "Tailored CV per selected role, with no invented facts",
              "Outreach drafts to up to 2 people per company, plus 2 follow-ups",
              "Cancel anytime",
            ].map((t) => (
              <li key={t} className="flex items-start gap-3">
                <Check className="mt-1 size-4 shrink-0 text-done-foreground" aria-hidden />
                {t}
              </li>
            ))}
          </ul>
          <p className="mt-8 text-sm leading-relaxed text-muted-foreground">
            Pay by Visa or Mastercard. Available for jobs in the US. We do not guarantee interviews or job offers.
          </p>
          <ButtonLink href="/signup" size="lg" className="mt-6">
            Start
          </ButtonLink>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
