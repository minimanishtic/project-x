// D158: the PDF of a shared brief. Same token rule as the page; nothing is logged.
import type { NextRequest } from "next/server";
import { adminDb } from "@/lib/admin-db";
import { briefForToken } from "@/lib/brief-link";

export async function GET(_request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = adminDb();
  const brief = await briefForToken(db, token);
  if (!brief?.filePath) return new Response("Not found", { status: 404 });
  const { data, error } = await db.storage.from("generated").download(brief.filePath);
  if (error || !data) return new Response("Not found", { status: 404 });
  const name = `${brief.companyName.replace(/[^\w .-]/g, "").trim() || "Brief"} - brief.pdf`;
  return new Response(data, {
    headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${name}"`, "cache-control": "private, no-store", "referrer-policy": "no-referrer", "x-robots-tag": "noindex" },
  });
}
