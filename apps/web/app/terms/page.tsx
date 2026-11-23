import { PRODUCT_NAME } from "@app/core/config";
import { DraftBanner, SiteFooter, SiteHeader } from "@/components/site-header";

export default function TermsPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-4 py-16 leading-relaxed sm:px-6 [&_h2]:tracking-tight [&_p]:text-muted-foreground">
        <DraftBanner what="legal review and final copy" />
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Terms of service</h1>
        <h2 className="mt-8 text-xl font-semibold">No placement or interview guarantee</h2>
        <p className="mt-2">
          {PRODUCT_NAME} helps you research companies, prepare work samples and draft outreach. We do not guarantee replies,
          interviews, job offers or any hiring outcome.
        </p>
        <h2 className="mt-8 text-xl font-semibold">You approve everything</h2>
        <p className="mt-2">
          Nothing is sent on your behalf without your approval. You are responsible for the messages you choose to send and for
          the accuracy of the information you give us.
        </p>
        <h2 className="mt-8 text-xl font-semibold">Billing</h2>
        <p className="mt-2">The subscription costs 99 US dollars per month. You can cancel anytime from your settings.</p>
        <h2 className="mt-8 text-xl font-semibold">Availability</h2>
        <p className="mt-2">You can use the service from any country. It covers jobs at companies in the United States.</p>
      </main>
      <SiteFooter />
    </>
  );
}
