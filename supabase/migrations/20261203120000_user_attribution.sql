-- Where a player came from (UTM, Meta click id, PERFMASTER path id), kept on the first
-- sign-up so that a sale can be credited to its source. First touch: a row is never replaced.
-- Server only, like player_profiles. To undo: supabase/rollback/20261203120000_user_attribution.down.sql
create table public.user_attribution (
  user_id uuid primary key references auth.users (id) on delete cascade,
  pm_pid text,
  pm_src text,
  -- Every parameter kept (utm_*, fbclid, pm_*), plus the landing path.
  utm jsonb not null default '{}'::jsonb,
  -- When the visitor first arrived with these parameters.
  attrib_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index user_attribution_pm_pid on public.user_attribution (pm_pid) where pm_pid is not null;
alter table public.user_attribution enable row level security;
revoke all on table public.user_attribution from public, anon, authenticated, service_role;
grant select, insert on table public.user_attribution to service_role;
