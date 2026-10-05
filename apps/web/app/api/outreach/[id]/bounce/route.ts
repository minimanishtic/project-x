import type { NextRequest } from "next/server";
import { json, withUser } from "@/lib/api";
import { markBounce } from "@/lib/outreach";

export async function POST(_r: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return withUser(async (user, db) => json(await markBounce(db, user.id, id)));
}
