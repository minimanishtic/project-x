import { PRODUCT_NAME } from "@app/core/config";
import { DraftBanner, SiteFooter, SiteHeader } from "@/components/site-header";

export default function PrivacyPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-4 py-16">
        <DraftBanner what="legal review and final copy" />
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Privacy policy</h1>
        <h2 className="mt-8 text-xl font-semibold">What we collect</h2>
        <p className="mt-2">
          Your email address, your CV, your job preferences, the drafts you approve and the outcomes you report. If you connect
          Gmail, we request permission to send email only. We never read your inbox.
        </p>
        <h2 className="mt-8 text-xl font-semibold">How we use it</h2>
        <p className="mt-2">
          To run your job search with {PRODUCT_NAME}: research companies, write drafts and send the messages you approve. We do
          not sell your data and we do not use tracking pixels in emails.
        </p>
        <h2 className="mt-8 text-xl font-semibold">Your controls</h2>
        <p className="mt-2">
          You can export your data or delete your account from settings. Deletion completes within 7 days.
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
