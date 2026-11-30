-- A payment that is given back takes the Moves back with it: the whole balance goes to zero.
-- One more kind of line in the ledger, always negative, written only by the function below.
alter table public.moves_ledger drop constraint moves_ledger_amount_matches_kind;
alter table public.moves_ledger add constraint moves_ledger_amount_matches_kind check (
  (kind in ('plan_allowance', 'pack', 'gift') and amount > 0)
  or (kind in ('contact', 'application') and amount <= 0)
  or (kind = 'refund' and amount >= 0)
  or (kind = 'clawback' and amount < 0)
);

-- Empties the player's balance, once per reference (a Stripe refund or dispute). Returns the
-- number of Moves taken back: 0 when there was nothing left or when it was already done.
create function public.clawback_moves(
  p_user uuid,
  p_reference text,
  p_label text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance integer;
begin
  perform pg_advisory_xact_lock(hashtext(p_user::text));

  if exists (select 1 from public.moves_ledger where reference = p_reference) then
    return 0;
  end if;

  select coalesce(sum(amount), 0) into v_balance
  from public.moves_ledger
  where user_id = p_user;

  if v_balance <= 0 then
    return 0;
  end if;

  insert into public.moves_ledger (user_id, amount, kind, reference, label)
  values (p_user, -v_balance, 'clawback', p_reference, p_label);

  return v_balance;
end;
$$;

revoke all on function public.clawback_moves(uuid, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.clawback_moves(uuid, text, text) to service_role;
