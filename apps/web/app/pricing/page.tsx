import Link from "next/link";
import { COMPANIES_PER_CYCLE, PRICE_USD_MONTHLY } from "@app/core/config";
import { DraftBanner, SiteFooter, SiteHeader } from "@/components/site-header";

export default function PricingPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-4 py-16">
        <DraftBanner what="founder copy" />
        <h1 className="text-3xl font-semibold">Pricing</h1>
        <div className="mt-8 rounded border border-neutral-200 p-6">
          <p className="text-4xl font-semibold">
            ${PRICE_USD_MONTHLY}
            <span className="text-base font-normal text-neutral-600"> per month, billed in USD</span>
          </p>
          <ul className="mt-6 space-y-2 text-neutral-800">
            <li>{COMPANIES_PER_CYCLE} researched companies per month</li>
            <li>A proof-of-work brief for each approved company</li>
            <li>Tailored CV per selected role, with no invented facts</li>
            <li>Outreach drafts to up to 2 people per company, plus 2 follow-ups</li>
            <li>Cancel anytime</li>
          </ul>
          <p className="mt-6 text-sm text-neutral-600">
            Pay by Visa or Mastercard. Available for jobs in the US. We do not guarantee interviews or job offers.
          </p>
          <Link href="/signup" className="mt-6 inline-block rounded bg-neutral-900 px-5 py-3 text-white">
            Start
          </Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
