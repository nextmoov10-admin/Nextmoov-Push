-- Announcements of trials and detections the scraper noticed on club sites.
-- Like contacts, they wait for an admin: nothing here is shown to players.

create table public.opportunity_findings (
  id text primary key,
  club_key text not null references public.scraped_clubs (club_key) on delete cascade,
  title text not null,
  excerpt text not null default '',
  date_text text not null default '',
  source_url text not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null
);
create index opportunity_findings_status_idx on public.opportunity_findings (status, club_key);

alter table public.opportunity_findings enable row level security;
revoke all on table public.opportunity_findings from public, anon, authenticated, service_role;
grant select, insert, update, delete on table public.opportunity_findings to service_role;
