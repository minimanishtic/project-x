// Queues and limits (SPEC 12.4 defaults, tuned in the Phase 5 load test).
// Trigger.dev v4.7 API: named limits via concurrencyLimit(); per-tenant pools via `perKey` + concurrencyKey at trigger time.
// Docs (accessed 2026-10-04): https://trigger.dev/docs/queue-concurrency
import { concurrencyLimit } from "@trigger.dev/sdk";

export const claudeRealtime = concurrencyLimit({ name: "claude-realtime", total: 20 });
export const apify = concurrencyLimit({ name: "apify", total: 5 });
export const apollo = concurrencyLimit({ name: "apollo", total: 2 });
export const atsFeeds = concurrencyLimit({ name: "ats-feeds", total: 10 });
export const docRender = concurrencyLimit({ name: "doc-render", total: 4 });

/** company-pipeline: 3 concurrent per user (trigger with concurrencyKey = user_id). */
export const COMPANY_PIPELINE_PER_USER = { perKey: 3 } as const;
/** gmail-send: 1 concurrent per mailbox (concurrencyKey = mailbox_id); daily cap enforced in code (SPEC 16). */
export const GMAIL_SEND_PER_MAILBOX = { perKey: 1 } as const;
