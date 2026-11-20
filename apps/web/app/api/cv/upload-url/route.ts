// POST /api/cv/upload-url (SPEC 8): signed upload URL for a PDF or DOCX, 5 MB max (enforced by the bucket).
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { withUser } from "@/lib/api";
import { cvUploadRefusal } from "@/lib/cv-upload";
import { must } from "@app/integrations/db";

const Body = z.object({ kind: z.enum(["pdf", "docx"]) });

export async function POST(request: NextRequest) {
  return withUser(async (user, db) => {
    // Subscription first (D139), not during a cycle, and within the daily cap (audit W3): refused before the stored file is replaced.
    const refusal = await cvUploadRefusal(db, user.id);
    if (refusal) return NextResponse.json(refusal.body, { status: refusal.status });
    const parsed = Body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Upload a PDF or a Word (.docx) file." }, { status: 400 });
    const path = `${user.id}/cv-${Date.now()}.${parsed.data.kind}`;
    const { data, error } = await db.storage.from("cvs").createSignedUploadUrl(path);
    if (error || !data) return NextResponse.json({ error: "Could not prepare the upload. Try again." }, { status: 500 });
    must(await db.from("profiles").update({ cv_path: path, cv_status: "uploaded", cv_error: null }).eq("user_id", user.id), "profiles update");
    return NextResponse.json({ path, token: data.token, signedUrl: data.signedUrl });
  });
}
