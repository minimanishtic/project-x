// Server-side Trigger.dev calls from the web app (complete a gate token, start a run).
// Docs (accessed 2026-10-04): https://trigger.dev/docs/wait-for-token
import { configure, wait } from "@trigger.dev/sdk";
import { NeedsKeyError } from "@app/core/env";

let configured = false;
function ensureConfigured(secretKey: string | undefined): void {
  if (!secretKey) throw new NeedsKeyError("TRIGGER_SECRET_KEY");
  if (!configured) {
    configure({ accessToken: secretKey });
    configured = true;
  }
}

export type CompleteToken = (tokenId: string, output: unknown) => Promise<void>;

export function triggerCompleteToken(secretKey: string | undefined): CompleteToken {
  return async (tokenId, output) => {
    ensureConfigured(secretKey);
    await wait.completeToken(tokenId, output);
  };
}
