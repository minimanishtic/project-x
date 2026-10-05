// Gmail send dispatcher, every 5 minutes (BUILD_PLAN 4.2). One run at a time, so each mailbox sends at most one
// email per tick and two ticks can never race (the conditional claim in send.ts is the second guard).
// Docs (accessed 2026-10-05): https://trigger.dev/docs/tasks/scheduled, https://trigger.dev/docs/queue-concurrency
import { schedules } from "@trigger.dev/sdk";
import { dispatchSends } from "../send";
import { sendDepsFromEnv } from "../send-deps";

export const sendDispatch = schedules.task({
  id: "gmail-send-dispatch",
  cron: "*/5 * * * *",
  concurrency: { total: 1 },
  run: async () => dispatchSends(sendDepsFromEnv()),
});
