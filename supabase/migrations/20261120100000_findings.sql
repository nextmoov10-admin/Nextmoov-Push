-- Review queue of the club scraper. The scraper proposes, the team approves:
-- nothing here reaches players until an admin validates it in /admin.

create table public.scraped_clubs (
  club_key text primary key check (club_key ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
  name text not null,
  region text not null default '',
  site text not null,
  logo_url text,
  platform text,
  -- queued: never visited. ok / empty: visited, with or without contacts.
  -- blocked: the site refuses robots (robots.txt, 403, 429, challenge). error: unreachable.
  status text not null default 'queued'
    check (status in ('queued', 'ok', 'empty', 'blocked', 'error')),
  pages integer not null default 0,
  note text not null default '',
  last_crawl timestamptz,
  created_at timestamptz not null default now()
);

create table public.contact_findings (
  id text primary key,
  club_key text not null references public.scraped_clubs (club_key) on delete cascade,
  kind text not null check (kind in ('phone', 'email')),
  value text not null,
  mobile boolean not null default false,
  person_name text not null default '',
  role_raw text not null default '',
  source_url text not null,
  methods text[] not null default '{}',
  score real not null default 0,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  contact_id text,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  unique (club_key, value)
);
create index contact_findings_status_idx on public.contact_findings (status, club_key);

alter table public.scraped_clubs enable row level security;
alter table public.contact_findings enable row level security;

-- No policy: server routes only, with the service role.
revoke all on table public.scraped_clubs, public.contact_findings
  from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.scraped_clubs, public.contact_findings
  to service_role;
