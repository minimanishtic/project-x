# Engine rollback

**How you find out:** `critic_fail_rate` for an agent after an engine release, admin QA queue filling up, users
rejecting most shortlists or assignments.

**Background:** every campaign is pinned to the engine version it started with (`campaigns.engine_version_id`).
New campaigns get the latest `released` version (production) from `engine_versions`. Changes ship one at a time
behind evals (`pnpm evals`).

**Do**
1. Find the bad version: `select id, semver, status, created_at from engine_versions where function = 'product' order by created_at desc;`
2. Retire it so new campaigns pin the previous release: `update engine_versions set status = 'retired' where id = '<bad id>';`
   (production data change: Manish runs it.)
3. In-flight campaigns stay on the bad version. For each one still before Gate 3, decide with Manish whether to
   repin it (`update campaigns set engine_version_id = '<previous id>' where id = ...`) or let it finish.
4. Revert the engine change in git (`engines/product/`), run `pnpm evals`, and note it in `engines/product/CHANGELOG.md`.

**Close:** new campaigns pin the previous version; evals pass on the reverted content.
