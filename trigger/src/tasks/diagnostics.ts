// Research plumbing check (V8, 2026-10-30): runs each research tool once on the deployed worker and reports pass or
// fail per tool with the error, so a broken key or vendor shows before a paid research run. Prints no secrets.
// Cost: one apify/web-fetch run and one Google search page (a few cents); free sources cost nothing. The Claude key is
// checked by listing one model, which is free; no message is sent to Claude.
import { task } from "@trigger.dev/sdk";
import { ClaudeAdapter } from "@app/integrations/claude";
import { googleSearch, webFetch } from "@app/integrations/research";
import { buildDeps } from "../deps";
import { describeKey } from "../key-shape";

interface Check {
  check: string;
  ok: boolean;
  detail: string;
}

/** Error text without anything that looks like a key or bearer token. */
const clean = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/(apify_api_|sk-ant-|tr_[a-z]+_|Bearer )\S+/g, "***").slice(0, 300);

export const researchDiagnostic = task({
  id: "research-diagnostic",
  maxDuration: 600,
  run: async (): Promise<{ passed: number; failed: number; checks: Check[] }> => {
    const deps = buildDeps(async () => {});
    const checks: Check[] = [];
    const add = async (check: string, fn: () => Promise<string>) => {
      try {
        checks.push({ check, ok: true, detail: await fn() });
      } catch (e) {
        checks.push({ check, ok: false, detail: clean(e) });
      }
    };
    const today = new Date().toISOString().slice(0, 10);
    const call = { userId: null, campaignId: null, step: "research:diagnostic" };

    await add("research tools configured (not demo mode)", async () => {
      if (!deps.research) throw new Error("WorkflowDeps.research is not set: the pipeline would use the older A6 path");
      return "yes";
    });
    if (!deps.research) return { passed: 0, failed: checks.length, checks };
    const r = deps.research(call, today, undefined);

    await add("APIFY_TOKEN present", async () => {
      if (!process.env.APIFY_TOKEN) throw new Error("APIFY_TOKEN is empty on this worker");
      return "set";
    });
    // Apify account check: https://docs.apify.com/api/v2/users-me-get (GET /v2/users/me).
    await add("Apify token accepted (GET /v2/users/me)", async () => {
      const res = await fetch("https://api.apify.com/v2/users/me", { headers: { authorization: `Bearer ${process.env.APIFY_TOKEN ?? ""}` } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = (await res.json()) as { data?: { username?: string; plan?: { id?: string } } };
      return `account ${body.data?.username ?? "?"}, plan ${body.data?.plan?.id ?? "?"}`;
    });
    await add("Apify monthly usage limit has room for one research run", async () => {
      const room = await r.env.apify.accountHeadroomUsd();
      if (room === null) throw new Error("limits not readable");
      if (room < r.env.apify.capUsd) throw new Error(`$${room.toFixed(2)} left, research needs up to $${r.env.apify.capUsd}`);
      return `$${room.toFixed(2)} left this month`;
    });
    await add("Apify actor run: apify/web-fetch on example.com", async () => {
      const o = await webFetch(r.env, "diagnostic", "https://example.com/").run();
      if (o.skipped) throw new Error(`skipped: ${o.skipped}`);
      if (!o.items.length) throw new Error(`returned ${o.returned} items, none usable`);
      return `${o.items.length} item, $${o.costUsd.toFixed(4)}`;
    });
    await add("Apify actor run: apify/google-search-scraper", async () => {
      const o = await googleSearch(r.env, "diagnostic", ["site:g2.com/products mixpanel"]).run();
      if (o.skipped) throw new Error(`skipped: ${o.skipped}`);
      if (!o.items.length) throw new Error(`returned ${o.returned} results, none usable`);
      return `${o.items.length} results, $${o.costUsd.toFixed(4)}`;
    });
    await add("Wayback (CDX)", async () => {
      const s = await r.env.free.wayback("https://mixpanel.com/", new Date(Date.now() - 180 * 86_400_000).toISOString().slice(0, 10), call);
      if (!s) throw new Error("no snapshot");
      return s.timestamp;
    });
    await add("SEC EDGAR (SEC_USER_AGENT)", async () => `${(await r.env.free.secFilings("Mixpanel", call, "2024-01-01")).length} filings`);
    await add("Hacker News", async () => `${(await r.env.free.hackerNews("Mixpanel", "2026-01-01", call)).length} hits`);
    await add("Research spend cap (RESEARCH_APIFY_MAX_USD)", async () => `$${process.env.RESEARCH_APIFY_MAX_USD ?? "3 (default)"}`);
    await add("Claude spend cap (DEV_MAX_LLM_USD)", async () => `$${process.env.DEV_MAX_LLM_USD ?? "not set"}`);
    // Claude key (V8 rerun, 2026-11-20: a rejected key passed this diagnostic because it made no Claude call).
    await add("ANTHROPIC_API_KEY looks like an Anthropic key", async () => {
      const shape = describeKey(process.env.ANTHROPIC_API_KEY, "sk-ant-");
      if (!shape.ok) throw new Error(shape.detail);
      return shape.detail;
    });
    await add("Claude key accepted (GET /v1/models, free)", async () => {
      if (!(deps.llm instanceof ClaudeAdapter)) throw new Error("this worker is not using the Claude adapter (demo mode)");
      return deps.llm.verifyKey();
    });

    const failed = checks.filter((c) => !c.ok).length;
    return { passed: checks.length - failed, failed, checks };
  },
});
