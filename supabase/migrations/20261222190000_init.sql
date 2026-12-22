-- OSC Tigers tracker: schema, public read access, editor-only write access.
--
-- Everybody may read. Writing requires an edit token in the `x-edit-token`
-- request header. A token is issued by editor_login(password). The password is
-- only stored as a bcrypt hash in private.editor_secret and is NOT part of this
-- repository: see README, "Edit password".

create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;

-- ---------------------------------------------------------------- tables
create table public.seasons (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 60),
  started_on date not null default current_date,
  closed_at timestamptz,
  -- Roster (names, numbers, positions) as it was when the season was closed.
  roster_snapshot jsonb,
  created_at timestamptz not null default now()
);
create unique index one_open_season on public.seasons ((true)) where closed_at is null;

create table public.players (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 60),
  jersey_number smallint check (jersey_number between 0 and 999),
  positions text[] not null check (
    cardinality(positions) > 0
    and positions <@ array['QB','C','WR','BL','CB','S']
  ),
  -- Practices before this date do not count against the player. Null: all count.
  joined_on date,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  season_id uuid not null references public.seasons (id),
  type text not null check (type in ('practice', 'gameday')),
  title text not null check (char_length(trim(title)) between 1 and 80),
  event_date date not null,
  start_time time,
  location text check (char_length(location) <= 120),
  created_at timestamptz not null default now()
);
create index events_season_idx on public.events (season_id, event_date);

-- A row means: this player was there.
create table public.attendance (
  event_id uuid not null references public.events (id) on delete cascade,
  player_id uuid not null references public.players (id),
  primary key (event_id, player_id)
);
create index attendance_player_idx on public.attendance (player_id);

-- Starting lineup of a game day, 5 on offense and 5 on defense.
-- Only players marked present can be in it.
create table public.lineup_slots (
  event_id uuid not null references public.events (id) on delete cascade,
  slot text not null check (slot in ('QB','C','WR1','WR2','WR3','CB1','CB2','S1','S2','BL')),
  side text not null generated always as (
    case when slot in ('QB','C','WR1','WR2','WR3') then 'offense' else 'defense' end
  ) stored,
  player_id uuid not null,
  primary key (event_id, slot),
  unique (event_id, side, player_id),
  foreign key (event_id, player_id)
    references public.attendance (event_id, player_id) on delete cascade
);
create index lineup_attendance_idx on public.lineup_slots (event_id, player_id);

create table public.games (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  opponent text not null check (char_length(trim(opponent)) between 1 and 60),
  kickoff time,
  our_score smallint check (our_score between 0 and 999),
  opp_score smallint check (opp_score between 0 and 999),
  created_at timestamptz not null default now(),
  check ((our_score is null) = (opp_score is null)),
  unique (id, event_id)
);
create index games_event_idx on public.games (event_id);

create table public.player_stats (
  game_id uuid not null,
  event_id uuid not null,
  player_id uuid not null,
  td_pass smallint not null default 0 check (td_pass >= 0),
  td_catch smallint not null default 0 check (td_catch >= 0),
  first_down smallint not null default 0 check (first_down >= 0),
  two_pt smallint not null default 0 check (two_pt >= 0),
  flag_pull smallint not null default 0 check (flag_pull >= 0),
  sack smallint not null default 0 check (sack >= 0),
  interception smallint not null default 0 check (interception >= 0),
  pass_breakup smallint not null default 0 check (pass_breakup >= 0),
  primary key (game_id, player_id),
  foreign key (game_id, event_id) references public.games (id, event_id) on delete cascade,
  -- No cascade: a player with recorded stats cannot be un-marked by accident.
  -- Deferred, so deleting a whole event can clear both tables in any order.
  foreign key (event_id, player_id) references public.attendance (event_id, player_id)
    deferrable initially deferred
);
create index player_stats_attendance_idx on public.player_stats (event_id, player_id);
create index player_stats_game_idx on public.player_stats (game_id, event_id);

-- ---------------------------------------------------------------- editor login
create table private.editor_secret (
  id boolean primary key default true check (id),
  password_hash text not null
);
create table private.edit_sessions (
  token_hash bytea primary key,
  expires_at timestamptz not null
);
create table private.login_failures (
  ip text not null,
  at timestamptz not null default now()
);
create index login_failures_at_idx on private.login_failures (at);

create function private.request_header(name text) returns text
language sql stable set search_path = '' as $$
  select nullif(current_setting('request.headers', true), '')::json ->> name
$$;

create function private.is_editor() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from private.edit_sessions
    where token_hash = extensions.digest(coalesce(private.request_header('x-edit-token'), ''), 'sha256')
      and expires_at > now()
  )
$$;

create function private.season_open(sid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.seasons where id = sid and closed_at is null)
$$;

create function private.event_open(eid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.events e join public.seasons s on s.id = e.season_id
    where e.id = eid and s.closed_at is null
  )
$$;

-- Returns {"token": "..."} or {"error": "wrong_password" | "too_many_attempts"}.
-- Does not raise, because raising would roll back the recorded failure.
create function public.editor_login(password text) returns json
language plpgsql security definer set search_path = '' as $$
declare
  client_ip text := coalesce(
    private.request_header('cf-connecting-ip'),
    split_part(private.request_header('x-forwarded-for'), ',', 1),
    'unknown');
  new_token text;
begin
  delete from private.login_failures where at < now() - interval '15 minutes';
  if (select count(*) from private.login_failures where ip = client_ip) >= 10
     or (select count(*) from private.login_failures) >= 200 then
    return json_build_object('error', 'too_many_attempts');
  end if;

  if not exists (
    select 1 from private.editor_secret s
    where s.password_hash = extensions.crypt(coalesce(password, ''), s.password_hash)
  ) then
    insert into private.login_failures (ip) values (client_ip);
    return json_build_object('error', 'wrong_password');
  end if;

  delete from private.edit_sessions where expires_at < now();
  new_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into private.edit_sessions
    values (extensions.digest(new_token, 'sha256'), now() + interval '30 days');
  return json_build_object('token', new_token);
end $$;

create function public.editor_check() returns boolean
language sql stable set search_path = '' as $$ select private.is_editor() $$;

create function public.editor_logout() returns void
language sql security definer set search_path = '' as $$
  delete from private.edit_sessions
  where token_hash = extensions.digest(coalesce(private.request_header('x-edit-token'), ''), 'sha256')
$$;

-- ---------------------------------------------------------------- operations
-- Atomic +1 / -1, so two people tracking at once never overwrite each other.
create function public.bump_stat(p_game uuid, p_player uuid, p_stat text, p_delta int)
returns void language plpgsql set search_path = '' as $$
begin
  if p_stat not in ('td_pass','td_catch','first_down','two_pt',
                    'flag_pull','sack','interception','pass_breakup') then
    raise exception 'unknown stat %', p_stat;
  end if;
  if p_delta not in (-1, 1) then raise exception 'delta must be 1 or -1'; end if;
  if not (select private.is_editor()) then
    raise insufficient_privilege using message = 'not logged in as editor';
  end if;

  if p_delta = 1 then
    execute format(
      'insert into public.player_stats as s (game_id, event_id, player_id, %1$I)
       select g.id, g.event_id, $2, 1 from public.games g where g.id = $1
       on conflict (game_id, player_id) do update set %1$I = s.%1$I + 1', p_stat)
      using p_game, p_player;
  else
    execute format(
      'update public.player_stats set %1$I = greatest(%1$I - 1, 0)
       where game_id = $1 and player_id = $2', p_stat)
      using p_game, p_player;
    delete from public.player_stats
    where game_id = p_game and player_id = p_player
      and td_pass + td_catch + first_down + two_pt
        + flag_pull + sack + interception + pass_breakup = 0;
  end if;
end $$;

-- Closes the open season with a copy of the roster and opens a new one.
create function public.close_season(p_new_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare old_id uuid; new_id uuid;
begin
  if not private.is_editor() then
    raise insufficient_privilege using message = 'not logged in as editor';
  end if;
  select id into old_id from public.seasons where closed_at is null for update;
  if old_id is null then raise exception 'no open season'; end if;

  update public.seasons set
    closed_at = now(),
    roster_snapshot = (
      select coalesce(jsonb_agg(to_jsonb(p) - 'created_at' order by p.name), '[]')
      from public.players p
      where p.active or exists (
        select 1 from public.attendance a join public.events e on e.id = a.event_id
        where a.player_id = p.id and e.season_id = old_id)
    )
  where id = old_id;

  insert into public.seasons (name) values (trim(p_new_name)) returning id into new_id;
  return new_id;
end $$;

-- ---------------------------------------------------------------- access rules
alter table public.seasons enable row level security;
alter table public.players enable row level security;
alter table public.events enable row level security;
alter table public.attendance enable row level security;
alter table public.lineup_slots enable row level security;
alter table public.games enable row level security;
alter table public.player_stats enable row level security;
alter table private.editor_secret enable row level security;
alter table private.edit_sessions enable row level security;
alter table private.login_failures enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated;
revoke all on all functions in schema private from public;
revoke all on all functions in schema public from public, anon, authenticated;

grant usage on schema public, private to anon, authenticated;
grant execute on function private.request_header(text), private.is_editor(),
  private.season_open(uuid), private.event_open(uuid) to anon, authenticated;
grant execute on function public.editor_login(text), public.editor_check(),
  public.editor_logout(), public.bump_stat(uuid, uuid, text, int),
  public.close_season(text) to anon, authenticated;

grant select on all tables in schema public to anon, authenticated;
grant insert, update, delete on public.players, public.events, public.attendance,
  public.lineup_slots, public.games, public.player_stats to anon, authenticated;
grant update (name) on public.seasons to anon, authenticated;

create policy read_all on public.seasons for select to anon, authenticated using (true);
create policy read_all on public.players for select to anon, authenticated using (true);
create policy read_all on public.events for select to anon, authenticated using (true);
create policy read_all on public.attendance for select to anon, authenticated using (true);
create policy read_all on public.lineup_slots for select to anon, authenticated using (true);
create policy read_all on public.games for select to anon, authenticated using (true);
create policy read_all on public.player_stats for select to anon, authenticated using (true);

create policy edit_name on public.seasons for update to anon, authenticated
  using ((select private.is_editor())) with check ((select private.is_editor()));

create policy ins on public.players for insert to anon, authenticated
  with check ((select private.is_editor()));
create policy upd on public.players for update to anon, authenticated
  using ((select private.is_editor())) with check ((select private.is_editor()));
create policy del on public.players for delete to anon, authenticated
  using ((select private.is_editor()));

-- Everything below belongs to a season and is locked once that season is closed.
create policy ins on public.events for insert to anon, authenticated
  with check ((select private.is_editor()) and private.season_open(season_id));
create policy upd on public.events for update to anon, authenticated
  using ((select private.is_editor()) and private.season_open(season_id))
  with check ((select private.is_editor()) and private.season_open(season_id));
create policy del on public.events for delete to anon, authenticated
  using ((select private.is_editor()) and private.season_open(season_id));

do $$
declare t text;
begin
  foreach t in array array['attendance', 'lineup_slots', 'games', 'player_stats'] loop
    execute format('create policy ins on public.%I for insert to anon, authenticated
      with check ((select private.is_editor()) and private.event_open(event_id))', t);
    execute format('create policy upd on public.%I for update to anon, authenticated
      using ((select private.is_editor()) and private.event_open(event_id))
      with check ((select private.is_editor()) and private.event_open(event_id))', t);
    execute format('create policy del on public.%I for delete to anon, authenticated
      using ((select private.is_editor()) and private.event_open(event_id))', t);
  end loop;
end $$;

insert into public.seasons (name) values ('Season 2027');
