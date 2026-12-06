-- Support for per-channel contact unlocks (email and phone separately, 1 Moov each).
-- A contact can be unlocked as a whole (channel = null) or by channel (email/phone).
-- Migration: existing full unlocks stay as is (channel = null).

-- Add channel column to purchases table
alter table public.purchases
add column channel text check (channel in ('email', 'phone', null));

-- Drop the existing unique constraint and create a new one that includes channel
alter table public.purchases
drop constraint purchases_user_id_item_type_item_id_key;

-- New unique constraint: allows per-channel unlocks
create unique index purchases_unique_idx
  on public.purchases (user_id, item_type, item_id, coalesce(channel, 'full'));

-- Update the spend_moves function to support channel parameter
create or replace function public.spend_moves(
  p_user uuid,
  p_type text,
  p_id text,
  p_moves integer,
  p_label text,
  p_channel text default null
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
    where user_id = p_user
      and item_type = p_type
      and item_id = p_id
      and channel is not distinct from p_channel
  ) then
    return 'duplicate';
  end if;

  if public.moves_balance(p_user) < p_moves then
    return 'insufficient';
  end if;

  insert into public.purchases (user_id, item_type, item_id, moves, channel)
  values (p_user, p_type, p_id, p_moves, p_channel)
  returning id into v_purchase_id;

  insert into public.moves_ledger (user_id, amount, kind, reference, label)
  values (p_user, -p_moves, p_type, 'spend:' || v_purchase_id, p_label);

  return 'ok';
end;
$$;

grant execute on function public.spend_moves(uuid, text, text, integer, text, text) to service_role;
