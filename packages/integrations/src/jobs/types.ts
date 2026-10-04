// Normalised job posting from any source (D14). Listings only; never LinkedIn (D15).
import { createHash } from "node:crypto";

export type JobSource = "greenhouse" | "lever" | "ashby" | "careers_page" | "apify_indeed" | "apify_google_jobs" | "apify_naukri";

export interface JobPosting {
  source: JobSource;
  source_job_id: string | null;
  title: string;
  company: string;
  url: string;
  location: string | null;
  country: string | null;
  remote: boolean | null;
  posted_at: string | null;
  description: string;
}

// ported from gods-i:tasks/hashing.py:9-35 (content_hash). Same job on different sources hashes differently on purpose.
export function dedupHash(j: Pick<JobPosting, "source" | "source_job_id" | "title" | "company" | "url">): string {
  let key: string;
  if (j.source_job_id) key = `${j.source}:${j.source_job_id}`;
  else {
    const url = j.url.replace(/^https?:\/\/(www\.)?/, "").split("?")[0]!.replace(/\/+$/, "");
    const title = j.title.toLowerCase().trim().replace(/\s+/g, " ");
    const company = j.company.toLowerCase().trim().replace(/\s+/g, " ");
    key = `${j.source}:${title}|${company}|${url}`;
  }
  return createHash("sha256").update(key).digest("hex");
}

const ENTITIES: Record<string, string> = { "&lt;": "<", "&gt;": ">", "&amp;": "&", "&quot;": '"', "&#39;": "'", "&nbsp;": " ", "&#x27;": "'" };

/** HTML (possibly entity-escaped, as Greenhouse returns) to plain text. */
export function htmlToText(html: string): string {
  const decoded = html.replace(/&(lt|gt|amp|quot|nbsp|#39|#x27);/g, (m) => ENTITIES[m] ?? m);
  return decoded
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6]|br)\s*>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&(lt|gt|amp|quot|nbsp|#39|#x27);/g, (m) => ENTITIES[m] ?? m)
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

export function isLinkedInUrl(url: string): boolean {
  return /(^|\.)linkedin\.com\b/i.test(new URL(url, "https://x.invalid").hostname);
}
