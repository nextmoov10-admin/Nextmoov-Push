-- Automatic discovery of clubs, country by country, from open sources.

alter table public.scraped_clubs
  add column country text not null default 'France',
  add column city text not null default '',
  -- Site without « www. », to recognise a club already followed under another name.
  add column host text,
  -- Where the club was first heard of: research file, admin, wikidata, osm.
  add column origin text not null default 'liste';

update public.scraped_clubs
  set host = regexp_replace(lower(substring(site from '^https?://([^/:?#]+)')), '^www\.', '');
create index scraped_clubs_host_idx on public.scraped_clubs (host);

-- « listed »: a club known by an open source that has no site of its own to visit.
alter table public.scraped_clubs drop constraint scraped_clubs_status_check;
alter table public.scraped_clubs add constraint scraped_clubs_status_check
  check (status in ('queued', 'ok', 'empty', 'blocked', 'error', 'listed'));

create table public.scraper_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.scraper_settings (key, value) values ('countries', '["France"]');

alter table public.scraper_settings enable row level security;
revoke all on table public.scraper_settings from public, anon, authenticated, service_role;
grant select, insert, update on table public.scraper_settings to service_role;
