-- Useful links, independent of the season.
create table public.links (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) between 1 and 80),
  url text not null check (url ~ '^https?://' and char_length(url) <= 1000),
  created_at timestamptz not null default now()
);

-- One row with the look of the app for everybody.
create table public.settings (
  id boolean primary key default true check (id),
  theme text not null default 'summer' check (theme in ('summer', 'winter'))
);
insert into public.settings (theme) values ('winter');

alter table public.links enable row level security;
alter table public.settings enable row level security;
revoke all on public.links, public.settings from anon, authenticated;
grant select on public.links, public.settings to anon, authenticated;
grant insert, update, delete on public.links to anon, authenticated;
grant update (theme) on public.settings to anon, authenticated;

create policy read_all on public.links for select to anon, authenticated using (true);
create policy ins on public.links for insert to anon, authenticated
  with check ((select private.is_editor()));
create policy upd on public.links for update to anon, authenticated
  using ((select private.is_editor())) with check ((select private.is_editor()));
create policy del on public.links for delete to anon, authenticated
  using ((select private.is_editor()));

create policy read_all on public.settings for select to anon, authenticated using (true);
create policy upd on public.settings for update to anon, authenticated
  using ((select private.is_editor())) with check ((select private.is_editor()));
