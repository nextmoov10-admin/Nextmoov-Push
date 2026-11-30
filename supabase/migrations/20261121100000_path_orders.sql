-- Accounts opened by the public path at payment time, before any password exists.
-- The e-mail leads back to the same account when the visitor comes again without having paid.
create table public.path_orders (
  email text primary key check (email = lower(email)),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.path_orders enable row level security;
revoke all on table public.path_orders from public, anon, authenticated, service_role;
grant select, insert, delete on table public.path_orders to service_role;
