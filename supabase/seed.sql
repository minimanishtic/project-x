-- Dev-only seed (BUILD_PLAN 0.4). Applied by `supabase db reset` on the LOCAL stack only.
-- Never run against staging or production (CLAUDE.md safety rails).
-- Fixture companies used by local runs and e2e tests. Users are created through the app (magic link via Mailpit).
insert into public.companies (domain, name, stage, size, hq, hq_country, markets, careers_url, ats_provider, ats_slug)
values
  ('example-fintech.test', 'Example Fintech', 'series_b', '51-200', 'Bengaluru', 'IN', '{IN}', 'https://example-fintech.test/careers', 'greenhouse', 'examplefintech'),
  ('example-devtools.test', 'Example DevTools', 'series_a', '11-50', 'San Francisco', 'US', '{US}', 'https://example-devtools.test/jobs', 'lever', 'exampledevtools'),
  ('example-health.test', 'Example Health', 'series_c', '201-500', 'New York', 'US', '{US,IN}', 'https://example-health.test/careers', 'ashby', 'examplehealth')
on conflict (domain) do nothing;
