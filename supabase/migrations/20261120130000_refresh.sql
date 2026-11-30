-- Going further at each visit, and noticing published contacts that left their site.

-- How many times the site was visited: later visits read more pages.
alter table public.scraped_clubs add column visits integer not null default 0;
update public.scraped_clubs set visits = 1 where last_crawl is not null;

-- Readable visits in a row where the value was no longer on the site.
alter table public.contact_findings add column missed integer not null default 0;
create index contact_findings_missed_idx on public.contact_findings (status, missed) where missed > 0;
