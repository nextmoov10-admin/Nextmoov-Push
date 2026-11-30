-- A player says an unlocked contact no longer answers. The team checks, then
-- gives the Move back (refund_purchase) or keeps the contact as it is.
create table public.contact_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  contact_id text not null,
  note text not null default '' check (char_length(note) <= 400),
  status text not null default 'pending' check (status in ('pending', 'refunded', 'refused')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  unique (user_id, contact_id)
);
create index contact_reports_status_idx on public.contact_reports (status, created_at);
alter table public.contact_reports enable row level security;
revoke all on table public.contact_reports from public, anon, authenticated, service_role;
grant select, insert, update on table public.contact_reports to service_role;
