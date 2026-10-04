import { NextResponse, type NextRequest } from "next/server";
import { serverEnv } from "@app/core/env";
import { createServiceClient } from "@app/integrations/db";
import { triggerCompleteToken } from "@app/integrations/trigger";
import { getUser } from "@/lib/auth";
import { decideGate } from "@/lib/gates";

export async function POST(request: NextRequest, { params }: { params: Promise<{ gateId: string }> }) {
  const user = await getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { gateId } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  const env = serverEnv();
  const res = await decideGate(
    { db: createServiceClient(env), completeToken: triggerCompleteToken(env.TRIGGER_SECRET_KEY) },
    user.id,
    gateId,
    body,
  );
  return NextResponse.json(res.body, { status: res.status });
}
