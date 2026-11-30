-- What a player says about themselves (onboarding and profile), kept on the server so that
-- it follows them from one device to the other and feeds the compatibility score and the
-- team's statistics. The photo stays on the device.
create table public.player_profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  profile jsonb not null default '{}'::jsonb,
  -- Copied out of the profile for counting.
  position text not null default '',
  level text not null default '',
  region text not null default '',
  city text not null default '',
  age integer,
  goal text not null default '',
  -- Answers of the three questions of the public path.
  answers jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.player_profiles enable row level security;
revoke all on table public.player_profiles from public, anon, authenticated, service_role;
grant select, insert, update on table public.player_profiles to service_role;
