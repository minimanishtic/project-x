# Apify output changed

**How you find out:** roles stage finds no roles for companies that clearly have openings; zod parse errors from the
Apify adapter in Sentry; shortlist built only from ATS feeds.

**Background:** job data comes from ATS feeds first (Greenhouse, Lever, Ashby; keyless), then the careers page, then
Apify actors for Indeed, Google Jobs and Naukri. No LinkedIn actors. Actors are third-party and their output shape
can change without notice.

**Check**
1. Sentry: which actor, which field failed to parse.
2. Run the actor once from the Apify console with the same input and compare fields with
   `packages/integrations/src/jobs/apify.ts`.

**Fix**
- Field renamed: update the mapping and the recorded fixture, add a test with the new shape, deploy (Manish).
- Actor broken or removed: switch to another actor for that board, or disable that board (ATS feeds still work).

**Close:** a fresh run returns roles; affected companies re-run from /admin.
