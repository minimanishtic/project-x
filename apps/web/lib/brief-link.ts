// D158: the public brief page /b/<token>. The token is the only key: unguessable, one per company in a user's list.
// Shows the latest released, non-superseded version (the concierge hold still applies). No view is logged: no tracking.
import { isBriefToken } from "@app/core";
import type { Db } from "@app/integrations/db";
import { must } from "@app/integrations/db";

export interface SharedBrief {
  candidateName: string;
  companyName: string;
  markdown: string;
  filePath: string | null;
}

export async function briefForToken(db: Db, token: string): Promise<SharedBrief | null> {
  if (!isBriefToken(token)) return null;
  const uc = must(await db.from("user_companies").select("id, companies!inner(name), campaigns!inner(user_id)").eq("brief_token", token).maybeSingle(), "user_companies read");
  if (!uc) return null;
  const a = must(await db
    .from("assignments")
    .select("body_json, file_path")
    .eq("user_company_id", uc.id)
    .eq("released_to_user", true)
    .neq("status", "superseded")
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle(), "assignments read");
  if (!a) return null;
  // Only the rendered text is needed: the same markdown the user saw and approved.
  const markdown = (a.body_json as { markdown?: unknown } | null)?.markdown;
  if (typeof markdown !== "string" || !markdown.trim()) return null;
  const userId = (uc.campaigns as unknown as { user_id: string }).user_id;
  const p = must(await db.from("profiles").select("cv_json").eq("user_id", userId).maybeSingle(), "profiles read");
  const name = (p?.cv_json as { name?: string } | null)?.name ?? "";
  return { candidateName: name, companyName: (uc.companies as unknown as { name: string }).name, markdown, filePath: a.file_path };
}

export type Block =
  | { kind: "h1"; text: string }
  | { kind: "h2"; text: string }
  | { kind: "p"; text: string }
  | { kind: "ol"; items: string[] }
  | { kind: "ul"; items: string[] }
  | { kind: "table"; head: string[]; rows: string[][] };

/** Splits the brief's Markdown into blocks. Text stays text: it is rendered by React, never as HTML. */
export function parseBrief(md: string): Block[] {
  const out: Block[] = [];
  const lines = md.split("\n");
  let i = 0;
  const cells = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
  while (i < lines.length) {
    const l = lines[i]!.trimEnd();
    if (!l.trim()) { i++; continue; }
    if (l.startsWith("## ")) { out.push({ kind: "h2", text: l.slice(3) }); i++; continue; }
    if (l.startsWith("# ")) { out.push({ kind: "h1", text: l.slice(2) }); i++; continue; }
    if (l.trim().startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i]!.trim().startsWith("|")) { rows.push(cells(lines[i]!)); i++; }
      const body = rows.slice(1).filter((r) => !r.every((c) => /^:?-{3,}:?$/.test(c)));
      out.push({ kind: "table", head: rows[0] ?? [], rows: body });
      continue;
    }
    const list = /^\s*(\d+\.|[-*])\s+/;
    if (list.test(l)) {
      const kind: "ol" | "ul" = /^\s*\d+\./.test(l) ? "ol" : "ul";
      const items: string[] = [];
      while (i < lines.length && list.test(lines[i]!)) { items.push(lines[i]!.replace(list, "").trim()); i++; }
      out.push({ kind, items });
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i]!.trim() && !/^(#|\||\s*(\d+\.|[-*])\s)/.test(lines[i]!)) { para.push(lines[i]!.trim()); i++; }
    out.push({ kind: "p", text: para.join(" ") });
  }
  return out;
}
