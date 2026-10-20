// Local worker (APP_ENV=local, no TRIGGER_SECRET_KEY): runs the workflow in its own process, like Trigger.dev
// would, and accepts commands from the web app over localhost. Start with `pnpm dev:worker`. Not durable.
import { createServer } from "node:http";
import { processRazorpayEvent } from "../trigger/src/billing-events";
import { localRunner } from "../trigger/src/local-runner";
import { dispatchSends } from "../trigger/src/send";
import { sendDepsFromEnv } from "../trigger/src/send-deps";

// Gmail dispatcher every 5 minutes, one run at a time (the Trigger.dev schedule does this in staging/production).
let dispatching = false;
async function dispatchOnce() {
  if (dispatching) return { skipped: "already running" };
  dispatching = true;
  try {
    return await dispatchSends(sendDepsFromEnv());
  } finally {
    dispatching = false;
  }
}
setInterval(() => void dispatchOnce().catch((e) => console.warn("[local-worker] send dispatch", e)), 5 * 60_000).unref();

const PORT = Number(process.env.LOCAL_WORKER_PORT ?? 3901);

createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200).end("ok");
    return;
  }
  if (req.method !== "POST" || (req.socket.remoteAddress ?? "").replace("::ffff:", "") !== "127.0.0.1") {
    res.writeHead(404).end();
    return;
  }
  let body = "";
  for await (const chunk of req) body += chunk;
  const send = (status: number, data: unknown) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(data));
  try {
    const b = JSON.parse(body || "{}") as Record<string, string>;
    switch (req.url) {
      case "/campaign":
        return send(200, { runId: localRunner.startCampaign(b.campaignId!) });
      case "/pipeline":
        return send(200, { runId: localRunner.startPipeline(b.userCompanyId!) });
      case "/parse-cv":
        localRunner.parseCv(b.userId!, b.path!);
        return send(202, { ok: true });
      case "/render-assignment":
        localRunner.renderAssignment(b.assignmentId!);
        return send(202, { ok: true });
      case "/drafts-ready":
        localRunner.draftsReady(b.gateId!);
        return send(202, { ok: true });
      case "/complete-token":
        await localRunner.completeToken(b.tokenId!, JSON.parse(b.output ?? "null"));
        return send(200, { ok: true });
      case "/razorpay-event": {
        // Local stand-in for the Trigger.dev task (D129): processed here and awaited, so a failure reaches the route
        // as an error and Razorpay resends (no Trigger.dev retries locally).
        const outcome = await processRazorpayEvent(JSON.parse(b.event!), (id, output) => localRunner.completeToken(id, output));
        return send(200, { runId: `local-razorpay-${outcome}` });
      }
      case "/send-dispatch":
        return send(200, await dispatchOnce());
      case "/errors":
        return send(200, localRunner.errors());
      default:
        return send(404, { error: "unknown command" });
    }
  } catch (e) {
    send(409, { error: e instanceof Error ? e.message : String(e) });
  }
}).listen(PORT, "127.0.0.1", () => console.log(`[local-worker] listening on 127.0.0.1:${PORT}`));
