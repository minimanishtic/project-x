// Phase 0 test workflow: pauses at Gate 1 and resumes when the API completes the token (BUILD_PLAN 0.10).
import { task } from "@trigger.dev/sdk";
import { serverEnv } from "@app/core/env";
import { createServiceClient } from "@app/integrations/db";
import { gate } from "../gate";
import { triggerTokens } from "../runtime";
import { supabaseGateStore } from "../stores";

export const gateDemo = task({
  id: "gate-demo",
  run: async (payload: { campaignId: string }) => {
    const db = createServiceClient(serverEnv());
    const decision = await gate(
      { tokens: triggerTokens, store: supabaseGateStore(db), notify: { gateReady: async () => {} } },
      { campaignId: payload.campaignId, kind: "g1", userCompanyId: null },
    );
    return { resumed: true, decision };
  },
});
