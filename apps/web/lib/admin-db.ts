import "server-only";
import { serverEnv } from "@app/core/env";
import { createServiceClient } from "@app/integrations/db";

export function adminDb() {
  return createServiceClient(serverEnv());
}

/** 15-minute signed URL for a private generated document (SPEC 7). */
export async function signedUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  const { data } = await adminDb().storage.from("generated").createSignedUrl(path, 15 * 60);
  return data?.signedUrl ?? null;
}
