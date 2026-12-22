-- A game counts for the record once the coach has finished it.
alter table public.games add column is_final boolean not null default false;
update public.games set is_final = true where our_score is not null;
alter table public.games add constraint final_needs_score
  check (not is_final or our_score is not null);
