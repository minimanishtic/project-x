// POST /api/cv/upload-url (SPEC 8): signed upload URL for a PDF or DOCX, 5 MB max (enforced by the bucket).
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { withUser } from "@/lib/api";

const Body = z.object({ kind: z.enum(["pdf", "docx"]) });

export async function POST(request: NextRequest) {
  return withUser(async (user, db) => {
    const parsed = Body.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "Upload a PDF or a Word (.docx) file." }, { status: 400 });
    const path = `${user.id}/cv-${Date.now()}.${parsed.data.kind}`;
    const { data, error } = await db.storage.from("cvs").createSignedUploadUrl(path);
    if (error || !data) return NextResponse.json({ error: "Could not prepare the upload. Try again." }, { status: 500 });
    await db.from("profiles").update({ cv_path: path, cv_status: "uploaded", cv_error: null }).eq("user_id", user.id);
    return NextResponse.json({ path, token: data.token, signedUrl: data.signedUrl });
  });
}
