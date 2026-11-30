-- Moves offered by the team from /admin: a credit that is neither bought nor part of a plan.
alter table public.moves_ledger drop constraint moves_ledger_amount_matches_kind;
alter table public.moves_ledger add constraint moves_ledger_amount_matches_kind check (
  (kind in ('plan_allowance', 'pack', 'gift') and amount > 0)
  or (kind in ('contact', 'application') and amount <= 0)
  or (kind = 'refund' and amount >= 0)
);
