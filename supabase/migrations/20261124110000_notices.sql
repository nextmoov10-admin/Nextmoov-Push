-- One information message per listed person (GDPR art. 14), with a personal removal link.
-- The row proves when the message left; the coordinate itself is not copied here.
create table public.contact_notices (
  contact_id text primary key check (char_length(contact_id) <= 80),
  token text not null unique check (char_length(token) between 24 and 64),
  channel text not null default 'email' check (channel in ('email')),
  status text not null check (status in ('sent', 'failed', 'removed')),
  attempts integer not null default 1,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index contact_notices_status_idx on public.contact_notices (status);
alter table public.contact_notices enable row level security;
revoke all on table public.contact_notices from public, anon, authenticated, service_role;
grant select, insert, update on table public.contact_notices to service_role;
