// RLS isolation tests (BUILD_PLAN 0.5, SPEC 7). Runs against the Supabase local stack.
// User A owns a full data graph. User B and anon must see none of it; global cache tables are closed to clients.
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asRole, connect, createUser, visibleCount } from "./helpers";

let db: pg.Client;
let userA: string;
let userB: string;
const ids: Record<string, string> = {};

const PER_USER_TABLES: { table: string; ownerFilter: () => string }[] = [
  { table: "profiles", ownerFilter: () => `user_id = '${userA}'` },
  { table: "subscriptions", ownerFilter: () => `user_id = '${userA}'` },
  { table: "mailboxes", ownerFilter: () => `user_id = '${userA}'` },
  { table: "campaigns", ownerFilter: () => `user_id = '${userA}'` },
  { table: "user_companies", ownerFilter: () => `campaign_id = '${ids.campaign}'` },
  { table: "gates", ownerFilter: () => `campaign_id = '${ids.campaign}'` },
  { table: "user_problem_fits", ownerFilter: () => `user_company_id = '${ids.userCompany}'` },
  { table: "assignments", ownerFilter: () => `user_company_id = '${ids.userCompany}'` },
  { table: "tailored_cvs", ownerFilter: () => `user_id = '${userA}'` },
  { table: "applications", ownerFilter: () => `user_id = '${userA}'` },
  { table: "outreach_messages", ownerFilter: () => `user_company_id = '${ids.userCompany}'` },
  { table: "usage_ledger", ownerFilter: () => `user_id = '${userA}'` },
  { table: "agent_runs", ownerFilter: () => `user_id = '${userA}'` },
  { table: "events", ownerFilter: () => `user_id = '${userA}'` },
  { table: "audit_log", ownerFilter: () => `subject_user_id = '${userA}'` },
  { table: "draft_edits", ownerFilter: () => `user_id = '${userA}'` },
];

const GLOBAL_TABLES = [
  "engine_versions",
  "companies",
  "company_signals",
  "problem_statements",
  "roles",
  "contacts",
  "suppression_list",
  "contact_touches",
  "processed_events",
  "app_settings",
  "engine_reviews",
];

async function one(sql: string, params: unknown[] = []): Promise<string> {
  const r = await db.query(sql, params);
  return r.rows[0].id as string;
}

beforeAll(async () => {
  db = await connect();
  userA = await createUser(db, "a");
  userB = await createUser(db, "b");
  const suffix = userA.slice(0, 8);

  ids.engine = await one(
    `insert into engine_versions (function, semver, config_json) values ('product', $1, '{}') returning id`,
    [`0.0.0-test-${suffix}`],
  );
  ids.company = await one(`insert into companies (domain, name) values ($1, 'Acme') returning id`, [`acme-${suffix}.test`]);
  await db.query(
    `insert into company_signals (company_id, type, source_url, observed_at) values ($1, 'funding_round', 'https://x.test', now())`,
    [ids.company],
  );
  await db.query(`insert into subscriptions (user_id, status) values ($1, 'active')`, [userA]);
  await db.query(`insert into mailboxes (user_id, email, vault_secret_id) values ($1, 'a@test.local', gen_random_uuid())`, [userA]);
  ids.campaign = await one(`insert into campaigns (user_id, engine_version_id, state) values ($1, $2, 'active') returning id`, [
    userA,
    ids.engine,
  ]);
  ids.userCompany = await one(
    `insert into user_companies (campaign_id, company_id, status) values ($1, $2, 'await_g3') returning id`,
    [ids.campaign, ids.company],
  );
  await db.query(`insert into gates (campaign_id, kind, token_id) values ($1, 'g2', $2)`, [ids.campaign, `tok-g2-${suffix}`]);
  await db.query(`insert into gates (campaign_id, user_company_id, kind, token_id) values ($1, $2, 'g3', $3)`, [
    ids.campaign,
    ids.userCompany,
    `tok-g3-${suffix}`,
  ]);
  ids.problem = await one(
    `insert into problem_statements (company_id, function, statement) values ($1, 'product', 'Onboarding drop-off') returning id`,
    [ids.company],
  );
  await db.query(`insert into user_problem_fits (user_company_id, problem_statement_id) values ($1, $2)`, [
    ids.userCompany,
    ids.problem,
  ]);
  await db.query(
    `insert into assignments (user_company_id, version, template_id, body_json, prompt_version, released_to_user) values
     ($1, 1, 't', '{}', 'v1', true), ($1, 2, 't', '{}', 'v1', false)`,
    [ids.userCompany],
  );
  ids.role = await one(
    `insert into roles (company_id, title, url, source, dedup_hash) values ($1, 'PM', 'https://x.test/j', 'greenhouse', $2) returning id`,
    [ids.company, `hash-${suffix}`],
  );
  await db.query(
    `insert into tailored_cvs (user_id, role_id, version, cv_json, fact_map_json, released_to_user) values
     ($1, $2, 1, '{}', '{}', true), ($1, $2, 2, '{}', '{}', false)`,
    [userA, ids.role],
  );
  await db.query(`insert into applications (user_id, user_company_id, role_id) values ($1, $2, $3)`, [
    userA,
    ids.userCompany,
    ids.role,
  ]);
  ids.contact = await one(
    `insert into contacts (company_id, name, title, email, email_status) values ($1, 'Pat', 'VP Product', 'pat@acme.test', 'verified') returning id`,
    [ids.company],
  );
  await db.query(
    `insert into outreach_messages (user_company_id, contact_id, kind, body, released_to_user) values
     ($1, $2, 'initial', 'hi', true), ($1, $2, 'follow_up_1', 'again', false)`,
    [ids.userCompany, ids.contact],
  );
  await db.query(`insert into contact_touches (contact_id, user_id, company_id) values ($1, $2, $3)`, [
    ids.contact,
    userA,
    ids.company,
  ]);
  await db.query(`insert into usage_ledger (user_id, campaign_id, step, vendor, cost_usd) values ($1, $2, 's', 'anthropic', 0.01)`, [
    userA,
    ids.campaign,
  ]);
  await db.query(`insert into agent_runs (user_id, campaign_id, agent, prompt_version, input_hash) values ($1, $2, 'A5', 'v1', 'h')`, [
    userA,
    ids.campaign,
  ]);
  await db.query(`insert into events (user_id, name) values ($1, 'test')`, [userA]);
  await db.query(`insert into audit_log (actor_id, subject_user_id, action, entity) values ($1, $1, 'test', 'x')`, [userA]);
  await db.query(`insert into suppression_list (email, reason) values ($1, 'test')`, [`s-${suffix}@test.local`]);
  await db.query(`insert into draft_edits (user_id, entity, entity_id, before_text, after_text, diff_json) values ($1,'assignment',gen_random_uuid(),'a','b','[]')`, [userA]);
  await db.query(`insert into processed_events (source, event_id) values ('test', $1)`, [`evt-${suffix}`]);
});

afterAll(async () => {
  // Deleting the auth users cascades to every per-user row.
  await db.query(`delete from auth.users where id = any($1)`, [[userA, userB]]);
  await db.query(`delete from companies where id = $1`, [ids.company]);
  await db.query(`delete from engine_versions where id = $1`, [ids.engine]);
  await db.query(`delete from suppression_list where email like 's-%@test.local'`);
  await db.query(`delete from processed_events where source = 'test'`);
  await db.end();
});

describe("profile trigger", () => {
  it("creates a profile row on sign-up with concierge off (D144) and role user", async () => {
    const r = await db.query(`select concierge, role from profiles where user_id = $1`, [userA]);
    expect(r.rows).toEqual([{ concierge: false, role: "user" }]);
  });
});

describe("per-user isolation", () => {
  for (const { table, ownerFilter } of PER_USER_TABLES) {
    it(`user B sees zero of user A's rows in ${table}`, async () => {
      const n = await asRole(db, userB, () => visibleCount(db, `select 1 from ${table} where ${ownerFilter()}`));
      expect(n).toBe(0);
    });

    it(`anon sees nothing in ${table}`, async () => {
      const n = await asRole(db, null, () => visibleCount(db, `select 1 from ${table}`));
      expect(n === 0 || n === "denied").toBe(true);
    });

    it(`user A can read own rows in ${table}`, async () => {
      const n = await asRole(db, userA, () => visibleCount(db, `select 1 from ${table} where ${ownerFilter()}`));
      expect(typeof n === "number" && n > 0).toBe(true);
    });
  }
});

describe("global cache and server-only tables", () => {
  for (const table of GLOBAL_TABLES) {
    it(`authenticated and anon get nothing from ${table}`, async () => {
      expect(await asRole(db, userA, () => visibleCount(db, `select 1 from ${table}`))).toBe("denied");
      expect(await asRole(db, null, () => visibleCount(db, `select 1 from ${table}`))).toBe("denied");
    });
  }
});

describe("concierge hold (released_to_user)", () => {
  it("hides unreleased assignments, CVs and outreach drafts from the owner", async () => {
    await asRole(db, userA, async () => {
      expect(await visibleCount(db, `select 1 from assignments where user_company_id = $1`, [ids.userCompany])).toBe(1);
      expect(await visibleCount(db, `select 1 from tailored_cvs where user_id = $1`, [userA])).toBe(1);
      expect(await visibleCount(db, `select 1 from outreach_messages where user_company_id = $1`, [ids.userCompany])).toBe(1);
    });
  });
});

describe("write protection", () => {
  it("lets the owner edit allowed profile columns", async () => {
    await asRole(db, userA, async () => {
      const r = await db.query(`update profiles set preferences_json = '{"remote": true}' where user_id = $1`, [userA]);
      expect(r.rowCount).toBe(1);
    });
  });

  it("blocks a user from making themselves admin or leaving concierge", async () => {
    await asRole(db, userA, async () => {
      expect(await visibleCount(db, `update profiles set role = 'admin' where user_id = $1 returning 1`, [userA])).toBe("denied");
      expect(await visibleCount(db, `update profiles set concierge = false where user_id = $1 returning 1`, [userA])).toBe(
        "denied",
      );
    });
  });

  it("blocks user B from editing user A's profile", async () => {
    await asRole(db, userB, async () => {
      const r = await db.query(`update profiles set style_notes = 'x' where user_id = $1`, [userA]);
      expect(r.rowCount).toBe(0);
    });
  });

  it("blocks client inserts into per-user tables", async () => {
    await asRole(db, userA, async () => {
      expect(
        await visibleCount(db, `insert into campaigns (user_id) values ($1) returning 1`, [userA]),
      ).toBe("denied");
      expect(await visibleCount(db, `insert into usage_ledger (user_id, step, vendor) values ($1, 's', 'v') returning 1`, [userA])).toBe(
        "denied",
      );
    });
  });

  it("never exposes the mailbox vault secret id to clients", async () => {
    await asRole(db, userA, async () => {
      expect(await visibleCount(db, `select vault_secret_id from mailboxes where user_id = $1`, [userA])).toBe("denied");
      expect(await visibleCount(db, `select email from mailboxes where user_id = $1`, [userA])).toBe(1);
    });
  });
});

describe("constraints", () => {
  it("requires user_company_id for g3 to g5 and forbids it for g1 and g2 (D16)", async () => {
    await expect(
      db.query(`insert into gates (campaign_id, kind, token_id) values ($1, 'g4', 'tok-bad-1')`, [ids.campaign]),
    ).rejects.toMatchObject({ code: "23514" });
    await expect(
      db.query(`insert into gates (campaign_id, user_company_id, kind, token_id) values ($1, $2, 'g1', 'tok-bad-2')`, [
        ids.campaign,
        ids.userCompany,
      ]),
    ).rejects.toMatchObject({ code: "23514" });
  });

  it("derives a unique send idempotency key from the message id", async () => {
    const r = await db.query(`select id, idempotency_key from outreach_messages where user_company_id = $1 limit 1`, [
      ids.userCompany,
    ]);
    expect(r.rows[0].idempotency_key).toBe(`send:${r.rows[0].id}`);
  });

  it("limits target markets to US and IN", async () => {
    await expect(db.query(`update profiles set target_markets = '{UK}' where user_id = $1`, [userA])).rejects.toMatchObject({
      code: "23514",
    });
  });
});

describe("Gmail refresh tokens in Vault (4.1)", () => {
  it("stores and reads a token only through the service-role functions", async () => {
    const mb = (await db.query(`select id from mailboxes where user_id = $1`, [userA])).rows[0].id as string;
    await db.query(`update mailboxes set vault_secret_id = null where id = $1`, [mb]);
    await db.query(`set role service_role`);
    try {
      await db.query(`select public.mailbox_token_put($1, 'rt-one')`, [mb]);
      await db.query(`select public.mailbox_token_put($1, 'rt-two')`, [mb]);
      expect((await db.query(`select public.mailbox_token_get($1) t`, [mb])).rows[0].t).toBe("rt-two");
    } finally {
      await db.query(`reset role`);
    }
    expect((await db.query(`select count(*)::int n from vault.secrets where name = $1`, [`gmail_refresh_${mb}`])).rows[0].n).toBe(1);
  });

  it("denies the token functions to signed-in users and anon", async () => {
    const mb = (await db.query(`select id from mailboxes where user_id = $1`, [userA])).rows[0].id as string;
    for (const who of [userA, null]) {
      expect(await asRole(db, who, () => visibleCount(db, `select public.mailbox_token_get($1)`, [mb]))).toBe("denied");
      expect(await asRole(db, who, () => visibleCount(db, `select public.mailbox_token_put($1, 'x')`, [mb]))).toBe("denied");
    }
  });

  it("deletes the Vault secret with the mailbox", async () => {
    const r = await db.query(`insert into mailboxes (user_id, email) values ($1, 'b@test.local') returning id`, [userB]);
    const mb = r.rows[0].id as string;
    await db.query(`select public.mailbox_token_put($1, 'rt-b')`, [mb]);
    await db.query(`delete from mailboxes where id = $1`, [mb]);
    expect((await db.query(`select count(*)::int n from vault.secrets where name = $1`, [`gmail_refresh_${mb}`])).rows[0].n).toBe(0);
  });
});
