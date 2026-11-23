// D158: public page for a brief linked from a cold email. No sign-in, no tracking, not indexed.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { BriefBody } from "@/components/brief-body";
import { adminDb } from "@/lib/admin-db";
import { briefForToken } from "@/lib/brief-link";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Brief", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function SharedBriefPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const brief = await briefForToken(adminDb(), token);
  if (!brief) notFound();
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-14">
      <p className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
        <span>
          A brief for {brief.companyName}{brief.candidateName ? ` by ${brief.candidateName}` : ""}.
        </span>
        {brief.filePath && (
          <a href={`/b/${token}/pdf`} className="inline-flex items-center gap-1.5 font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground">
            <Download className="size-4" aria-hidden />
            Download PDF
          </a>
        )}
      </p>
      <article className="mt-6 rounded-2xl border border-border bg-card px-5 py-8 shadow-xs sm:px-12 sm:py-12">
        <BriefBody markdown={brief.markdown} />
      </article>
    </main>
  );
}
