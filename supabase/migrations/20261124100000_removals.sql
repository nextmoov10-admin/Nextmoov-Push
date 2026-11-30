-- People listed in the Réseau can ask to be taken out.
-- removal_requests: what they send from the public form; the team checks, then removes.
-- contact_optouts: the exclusion list. Only a hash of the coordinate is kept, so that the
-- crawler never proposes it again while the coordinate itself is gone from the base.
create table public.removal_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) <= 120),
  club text not null default '' check (char_length(club) <= 160),
  value text not null check (char_length(value) <= 200),
  reply_email text not null default '' check (char_length(reply_email) <= 160),
  message text not null default '' check (char_length(message) <= 600),
  status text not null default 'pending' check (status in ('pending', 'done', 'refused')),
  removed integer not null default 0,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null
);
create index removal_requests_status_idx on public.removal_requests (status, created_at);

create table public.contact_optouts (
  value_hash text primary key check (char_length(value_hash) = 64),
  kind text not null check (kind in ('phone', 'email')),
  origin text not null default 'form' check (origin in ('form', 'link', 'admin')),
  created_at timestamptz not null default now()
);

alter table public.removal_requests enable row level security;
alter table public.contact_optouts enable row level security;
revoke all on table public.removal_requests from public, anon, authenticated, service_role;
revoke all on table public.contact_optouts from public, anon, authenticated, service_role;
grant select, insert, update on table public.removal_requests to service_role;
grant select, insert on table public.contact_optouts to service_role;
grant delete on table public.contact_reports to service_role;
