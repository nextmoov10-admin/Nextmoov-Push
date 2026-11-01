-- Moves: immutable ledger, purchases and Stripe links.
-- The balance is the sum of the ledger, written only by the functions below.

create table public.moves_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  amount integer not null,
  kind text not null,
  reference text not null unique,
  label text not null,
  created_at timestamptz not null default now(),
  constraint moves_ledger_amount_matches_kind check (
    (kind in ('plan_allowance', 'pack') and amount > 0)
    or (kind in ('contact', 'application') and amount <= 0)
    or (kind = 'refund' and amount >= 0)
  )
);
create index moves_ledger_user_created_idx
  on public.moves_ledger (user_id, created_at desc);

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  item_type text not null check (item_type in ('contact', 'application')),
  item_id text not null,
  moves integer not null check (moves >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, item_type, item_id)
);

create table public.stripe_customers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stripe_customer_id text not null unique
);

create table public.subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  stripe_customer_id text not null,
  stripe_subscription_id text not null unique,
  plan text not null check (plan in ('starter', 'medium', 'premium')),
  status text not null,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false
);

alter table public.moves_ledger enable row level security;
alter table public.purchases enable row level security;
alter table public.stripe_customers enable row level security;
alter table public.subscriptions enable row level security;

create policy "Players read their own ledger" on public.moves_ledger
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Players read their own purchases" on public.purchases
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Players read their own Stripe customer" on public.stripe_customers
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Players read their own subscription" on public.subscriptions
  for select to authenticated using (user_id = (select auth.uid()));

-- Supabase grants everything on new objects by default: start from nothing.
revoke all on table
  public.moves_ledger, public.purchases, public.stripe_customers, public.subscriptions
  from public, anon, authenticated, service_role;

grant select on table
  public.moves_ledger, public.purchases, public.stripe_customers, public.subscriptions
  to authenticated, service_role;

-- Stripe webhooks keep these two in sync directly. The ledger and purchases
-- have no direct write, even for service_role.
grant insert, update, delete on table public.stripe_customers, public.subscriptions
  to service_role;

-- Invoker on purpose: RLS limits a player to their own balance.
create function public.moves_balance(p_user uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select coalesce(sum(amount), 0)::integer
  from public.moves_ledger
  where user_id = p_user;
$$;

-- Ignores a reference already seen, so a replayed Stripe event credits once.
create function public.credit_moves(
  p_user uuid,
  p_amount integer,
  p_kind text,
  p_reference text,
  p_label text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_amount <= 0 then
    raise exception 'credit_moves: amount must be positive';
  end if;

  insert into public.moves_ledger (user_id, amount, kind, reference, label)
  values (p_user, p_amount, p_kind, p_reference, p_label)
  on conflict (reference) do nothing;

  return found;
end;
$$;

-- Returns ok, duplicate or insufficient. The per-player lock makes the checks
-- and the writes atomic. Each purchase gets its own ledger reference, so an
-- item can be bought again after a refund.
create function public.spend_moves(
  p_user uuid,
  p_type text,
  p_id text,
  p_moves integer,
  p_label text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext(p_user::text));

  if exists (
    select 1 from public.purchases
    where user_id = p_user and item_type = p_type and item_id = p_id
  ) then
    return 'duplicate';
  end if;

  if public.moves_balance(p_user) < p_moves then
    return 'insufficient';
  end if;

  insert into public.purchases (user_id, item_type, item_id, moves)
  values (p_user, p_type, p_id, p_moves)
  returning id into v_purchase_id;

  insert into public.moves_ledger (user_id, amount, kind, reference, label)
  values (p_user, -p_moves, p_type, 'spend:' || v_purchase_id, p_label);

  return 'ok';
end;
$$;

-- Gives the Moves back and removes the purchase. The ledger keeps both entries.
-- Returns false when the reference was already used or nothing is owned.
create function public.refund_purchase(
  p_user uuid,
  p_type text,
  p_id text,
  p_reference text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_purchase_id uuid;
  v_moves integer;
  v_label text;
begin
  perform pg_advisory_xact_lock(hashtext(p_user::text));

  if exists (select 1 from public.moves_ledger where reference = p_reference) then
    return false;
  end if;

  delete from public.purchases
  where user_id = p_user and item_type = p_type and item_id = p_id
  returning id, moves into v_purchase_id, v_moves;

  if not found then
    return false;
  end if;

  select label into v_label
  from public.moves_ledger
  where reference = 'spend:' || v_purchase_id;

  insert into public.moves_ledger (user_id, amount, kind, reference, label)
  values (p_user, v_moves, 'refund', p_reference, 'Remboursement : ' || v_label);

  return true;
end;
$$;

-- Postgres grants EXECUTE to PUBLIC by default and Supabase adds its own roles.
revoke all on function public.moves_balance(uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.credit_moves(uuid, integer, text, text, text)
  from public, anon, authenticated, service_role;
revoke all on function public.spend_moves(uuid, text, text, integer, text)
  from public, anon, authenticated, service_role;
revoke all on function public.refund_purchase(uuid, text, text, text)
  from public, anon, authenticated, service_role;

grant execute on function public.moves_balance(uuid) to authenticated, service_role;
grant execute on function public.credit_moves(uuid, integer, text, text, text) to service_role;
grant execute on function public.spend_moves(uuid, text, text, integer, text) to service_role;
grant execute on function public.refund_purchase(uuid, text, text, text) to service_role;
