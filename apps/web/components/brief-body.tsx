import type { ReactNode } from "react";
import { parseBrief } from "@/lib/brief-link";
import { sourceLinks } from "@/lib/brief-links";

/** Links the addresses in the code-built sources list; every other address stays plain text (audit A7). */
function linked(text: string): ReactNode[] {
  return sourceLinks(text).map((part, i) =>
    typeof part === "string" ? part : <a key={i} href={part.href} rel="noopener noreferrer nofollow" className="break-all underline decoration-border underline-offset-2 hover:decoration-foreground">{part.href}</a>,
  );
}

/**
 * A brief as its reader sees it: headings, paragraphs, lists and tables. The same on the public page a recipient opens
 * and on the page where the user reviews it. Text is rendered by React, never as HTML.
 */
export function BriefBody({ markdown, inPage = false }: { markdown: string; inPage?: boolean }) {
  // On the public page the brief's title is the page's title. Inside the product the page already has one.
  const H1 = inPage ? "h3" : "h1";
  const H2 = inPage ? "h4" : "h2";
  return (
    <div className="space-y-4 text-[0.9375rem] leading-relaxed sm:text-base">
      {parseBrief(markdown).map((b, i) => {
        if (b.kind === "h1") return <H1 key={i} className="text-2xl font-semibold tracking-tight text-balance">{b.text}</H1>;
        if (b.kind === "h2") return <H2 key={i} className="pt-3 text-lg font-semibold tracking-tight">{b.text}</H2>;
        if (b.kind === "p") return <p key={i}>{linked(b.text)}</p>;
        if (b.kind === "ol" || b.kind === "ul") {
          const items = b.items.map((t, j) => <li key={j}>{linked(t)}</li>);
          return b.kind === "ol" ? <ol key={i} className="list-decimal space-y-1.5 pl-6">{items}</ol> : <ul key={i} className="list-disc space-y-1.5 pl-6">{items}</ul>;
        }
        return (
          <div key={i} className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full border-collapse text-sm">
              <thead className="bg-muted"><tr>{b.head.map((h, j) => <th key={j} className="border-b border-border p-2.5 text-left font-medium">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-border">{b.rows.map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k} className="p-2.5 align-top">{linked(c)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}
