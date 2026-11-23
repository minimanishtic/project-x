import Link from "next/link";
import { COMPANIES_PER_CYCLE, PRICE_USD_MONTHLY, PRODUCT_NAME } from "@app/core/config";
import { DraftBanner, SiteFooter, SiteHeader } from "@/components/site-header";

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-4 py-16">
        <DraftBanner what="founder copy" />
        <h1 className="text-4xl font-semibold tracking-tight">Reach the people who hire for your role, with work that shows you can do it.</h1>
        <p className="mt-6 max-w-2xl text-lg text-neutral-700">
          {PRODUCT_NAME} picks {COMPANIES_PER_CYCLE} companies a month that fit your experience, researches each one, drafts a
          one-page piece of work on a real problem they have, tailors your CV and writes the outreach. You approve every step.
          Nothing is sent without you.
        </p>
        <div className="mt-8 flex gap-3">
          <Link href="/signup" className="rounded bg-neutral-900 px-5 py-3 text-white">
            Start
          </Link>
          <Link href="/pricing" className="rounded border border-neutral-300 px-5 py-3">
            ${PRICE_USD_MONTHLY} a month
          </Link>
        </div>
        <section className="mt-16 grid gap-6 sm:grid-cols-3">
          {[
            ["Targeted", `${COMPANIES_PER_CYCLE} companies a month, chosen for fit and timing, each with sources.`],
            ["Proof of work", "A one-page assignment per company on a problem you have solved before."],
            ["You stay in control", "Five approval steps. You see and edit everything before it goes out."],
          ].map(([t, d]) => (
            <div key={t}>
              <h2 className="font-semibold">{t}</h2>
              <p className="mt-2 text-neutral-700">{d}</p>
            </div>
          ))}
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
