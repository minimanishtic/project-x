// D158: public page for a brief linked from a cold email. No sign-in, no tracking, not indexed.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { adminDb } from "@/lib/admin-db";
import { briefForToken, parseBrief } from "@/lib/brief-link";
import { sourceLinks } from "@/lib/brief-links";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Brief", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** Links the addresses in the code-built sources list; every other address stays plain text (audit A7). */
function linked(text: string): ReactNode[] {
  return sourceLinks(text).map((part, i) =>
    typeof part === "string" ? part : <a key={i} href={part.href} rel="noopener noreferrer nofollow" className="break-all underline">{part.href}</a>,
  );
}

export default async function SharedBriefPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const brief = await briefForToken(adminDb(), token);
  if (!brief) notFound();
  return (
    <main className="mx-auto max-w-2xl space-y-4 px-4 py-10 text-neutral-900">
      <p className="text-sm text-neutral-600">
        A brief for {brief.companyName}{brief.candidateName ? ` by ${brief.candidateName}` : ""}.
        {brief.filePath && <> <a href={`/b/${token}/pdf`} className="underline">Download PDF</a></>}
      </p>
      {parseBrief(brief.markdown).map((b, i) => {
        if (b.kind === "h1") return <h1 key={i} className="text-2xl font-semibold">{b.text}</h1>;
        if (b.kind === "h2") return <h2 key={i} className="pt-2 text-lg font-semibold">{b.text}</h2>;
        if (b.kind === "p") return <p key={i} className="leading-relaxed">{linked(b.text)}</p>;
        if (b.kind === "ol" || b.kind === "ul") {
          const items = b.items.map((t, j) => <li key={j}>{linked(t)}</li>);
          return b.kind === "ol" ? <ol key={i} className="list-decimal space-y-1 pl-6">{items}</ol> : <ul key={i} className="list-disc space-y-1 pl-6">{items}</ul>;
        }
        return (
          <div key={i} className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead><tr>{b.head.map((h, j) => <th key={j} className="border border-neutral-300 p-2 text-left">{h}</th>)}</tr></thead>
              <tbody>{b.rows.map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k} className="border border-neutral-300 p-2 align-top">{linked(c)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        );
      })}
    </main>
  );
}
