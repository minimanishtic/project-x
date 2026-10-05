import type { NextRequest } from "next/server";
import { json, withUser } from "@/lib/api";
import { editParsedCv, type CvEdit } from "@/lib/cv-edit";

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as CvEdit | null;
  if (!body || !Array.isArray(body.bullets)) return json({ status: 400, body: { error: "Invalid request." } });
  return withUser(async (user, db) => json(await editParsedCv(db, user.id, body)));
}
