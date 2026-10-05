import type { NextRequest } from "next/server";
import { json, withUser } from "@/lib/api";
import { setApplicationStatus } from "@/lib/metrics";

export async function POST(request: NextRequest) {
  const b = (await request.json().catch(() => ({}))) as { userCompanyId?: string; roleId?: string; status?: string };
  return withUser(async (user, db) => json(await setApplicationStatus(db, user.id, { userCompanyId: String(b.userCompanyId), roleId: String(b.roleId), status: String(b.status) })));
}
