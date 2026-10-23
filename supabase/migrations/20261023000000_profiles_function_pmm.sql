-- C3 (D143): product marketing / demand gen ('pmm') is the launch function. The inline check from the core schema
-- has Postgres's default name profiles_function_check. Existing values stay valid; the app offers only 'pmm'.
alter table public.profiles drop constraint profiles_function_check;
alter table public.profiles add constraint profiles_function_check
  check (function in ('product', 'bd', 'sales', 'marketing', 'project_management', 'hr', 'pmm'));
