-- ============================================================
-- SuperBowl Rivals — database setup
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- Safe to run more than once.
-- ============================================================

-- The one admin account (by username, case-insensitive)
create or replace function public._admin_username() returns text language sql immutable as $$ select 'acaciaboat_'::text $$;

-- ---------- Profiles (one per player) ----------
create table if not exists public.profiles (
  id            uuid primary key references auth.users on delete cascade,
  username      text unique not null,
  display_name  text not null check (char_length(display_name) between 1 and 16),
  rank          integer not null default 1 check (rank >= 1),
  jersey_color  text not null default 'blue'
                check (jersey_color in ('red','orange','yellow','green','blue','indigo','violet','black','white')),
  is_admin      boolean not null default false,
  wins          int not null default 0,
  losses        int not null default 0,
  created_at    timestamptz not null default now()
);

alter table public.profiles add column if not exists banned boolean not null default false;      -- permanent ban
alter table public.profiles add column if not exists banned_until timestamptz;                     -- timed ban
alter table public.profiles add column if not exists muted_until timestamptz;                      -- warned: can't chat until then
alter table public.profiles add column if not exists appear_offline boolean not null default false; -- hidden from the online list, no invites / duels
alter table public.profiles add column if not exists gold integer not null default 0;              -- +10 per online win
alter table public.profiles drop constraint if exists gold_not_negative;
alter table public.profiles add constraint gold_not_negative check (gold >= 0);
-- Helmet color (set in the Inventory). null = matches the jersey.
alter table public.profiles add column if not exists helmet_color text;
-- (the allowed colors, including neon skins, are set in the Shop section at the end)

-- Is this player banned right now? (permanent, or a timed ban that hasn't run out)
create or replace function public._is_banned(uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select banned or coalesce(banned_until > now(), false) from profiles where id = uid), false);
$$;
revoke execute on function public._is_banned(uuid) from public, anon;
grant execute on function public._is_banned(uuid) to authenticated;

-- Ranks are whole numbers and never go below 1 (upgrades older installs)
do $$
begin
  if (select data_type from information_schema.columns
       where table_schema = 'public' and table_name = 'profiles' and column_name = 'rank') <> 'integer' then
    alter table public.profiles drop constraint if exists profiles_rank_check;
    alter table public.profiles alter column rank type integer using greatest(1, round(rank))::integer;
  end if;
end $$;
alter table public.profiles alter column rank set default 1;
alter table public.profiles drop constraint if exists profiles_rank_check;
alter table public.profiles drop constraint if exists rank_at_least_one;
alter table public.profiles add constraint rank_at_least_one check (rank >= 1);

-- One-time reset: everyone back to rank 1 (runs only the first time this file is run)
create table if not exists public.app_migrations (name text primary key, ran_at timestamptz not null default now());
alter table public.app_migrations enable row level security;
revoke all on public.app_migrations from anon, authenticated;
do $$
begin
  if not exists (select 1 from public.app_migrations where name = 'reset_ranks_to_1') then
    update public.profiles set rank = 1;
    insert into public.app_migrations (name) values ('reset_ranks_to_1');
  end if;
end $$;

-- No two players can share a username or display name (ignoring upper/lower case).
-- Existing duplicate display names get a short suffix first so the rule can be added.
with d as (
  select id, row_number() over (partition by lower(display_name) order by created_at, id) as rn
  from public.profiles
)
update public.profiles p
   set display_name = left(p.display_name, 11) || '_' || substr(replace(p.id::text, '-', ''), 1, 4)
  from d where d.id = p.id and d.rn > 1;
create unique index if not exists profiles_username_lower on public.profiles (lower(username));
create unique index if not exists profiles_display_name_lower on public.profiles (lower(display_name));

-- Only AcaciaBoat_ is an admin
update public.profiles set is_admin = (lower(username) = public._admin_username())
 where is_admin is distinct from (lower(username) = public._admin_username());

-- Lock it: every time a profile is created or changed, is_admin is set from the username.
-- Nobody else can ever end up with the admin panel or the ADMIN tag.
create or replace function public._lock_admin() returns trigger language plpgsql as $$
begin
  new.is_admin := lower(new.username) = public._admin_username();
  return new;
end $$;
drop trigger if exists lock_admin on public.profiles;
create trigger lock_admin before insert or update on public.profiles
  for each row execute function public._lock_admin();

alter table public.profiles enable row level security;

drop policy if exists "profiles are readable by players" on public.profiles;
create policy "profiles are readable by players" on public.profiles
  for select to authenticated using (true);

drop policy if exists "players update their own profile" on public.profiles;
create policy "players update their own profile" on public.profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

-- Players may only change their name and jersey color. Rank, wins and admin
-- status can only be changed by the server functions below.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, jersey_color, helmet_color) on public.profiles to authenticated;

-- Create a profile automatically when someone signs up.
-- The username always matches the login (so nobody can claim someone else's name),
-- and the display name gets a number added if another player already uses it.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  login text := split_part(new.email, '@', 1);
  wanted text := new.raw_user_meta_data->>'username';
  uname text := left(case when lower(wanted) = lower(login) then wanted else login end, 16);
  dname text := uname;
  tries int := 0;
begin
  while exists (select 1 from profiles where lower(display_name) = lower(dname)) and tries < 30 loop
    tries := tries + 1;
    dname := left(uname, 12) || (1000 + floor(random() * 9000))::int;
  end loop;
  insert into public.profiles (id, username, display_name, is_admin)
  values (new.id, uname, dname, lower(uname) = _admin_username())
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Suggestions ----------
create table if not exists public.suggestions (
  id          bigserial primary key,
  user_id     uuid references public.profiles(id) on delete set null default auth.uid(),
  body        text not null check (char_length(body) between 1 and 1000),
  created_at  timestamptz not null default now()
);

alter table public.suggestions enable row level security;

drop policy if exists "players send suggestions" on public.suggestions;
create policy "players send suggestions" on public.suggestions
  for insert to authenticated with check (
    user_id = auth.uid() and not public._is_banned(auth.uid()));

drop policy if exists "admin reads suggestions" on public.suggestions;
create policy "admin reads suggestions" on public.suggestions
  for select to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and is_admin and lower(username) = public._admin_username()));

drop policy if exists "admin deletes suggestions" on public.suggestions;
create policy "admin deletes suggestions" on public.suggestions
  for delete to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and is_admin and lower(username) = public._admin_username()));

revoke all on public.suggestions from anon, authenticated;
grant select, insert, delete on public.suggestions to authenticated;
grant usage on sequence public.suggestions_id_seq to authenticated;

-- ---------- Matchmaking queue and matches ----------
create table if not exists public.match_queue (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  joined_at  timestamptz not null default now(),
  last_seen  timestamptz not null default now()
);
-- 'full' = a whole game (PLAY), 'ot' = OT Showdown, 'chaos' = Weather Chaos. Players only get paired with the same mode.
alter table public.match_queue add column if not exists mode text not null default 'full';
alter table public.match_queue drop constraint if exists match_queue_mode_valid;
alter table public.match_queue add constraint match_queue_mode_valid check (mode in ('full','ot','chaos'));
alter table public.match_queue enable row level security;
revoke all on public.match_queue from anon, authenticated;  -- only reachable through functions

create table if not exists public.matches (
  id           uuid primary key default gen_random_uuid(),
  p1           uuid not null references public.profiles(id) on delete cascade,  -- host, calls the coin toss
  p2           uuid not null references public.profiles(id) on delete cascade,
  p1_joined    boolean not null default false,
  p2_joined    boolean not null default true,
  status       text not null default 'active' check (status in ('active','finished')),
  p1_score     int not null default 0,
  p2_score     int not null default 0,
  winner       uuid,
  rank_moved   numeric,
  rank_lost    numeric,
  p1_seen      timestamptz not null default now(),
  p2_seen      timestamptz not null default now(),
  created_at   timestamptz not null default now(),
  finished_at  timestamptz
);
alter table public.matches add column if not exists rank_lost numeric;
-- 'ranked' = found through PLAY, 'challenge' = a friend duel, 'showdown' = OT Showdown (ranked, overtime only)
alter table public.matches add column if not exists kind text not null default 'ranked';
alter table public.matches drop constraint if exists matches_kind_valid;
alter table public.matches add constraint matches_kind_valid check (kind in ('ranked','challenge','showdown'));
-- The game mode: 'full' game, 'ot' = OT Showdown (overtime only), 'chaos' = Weather Chaos (the big weather wheel)
alter table public.matches add column if not exists mode text not null default 'full';
alter table public.matches drop constraint if exists matches_mode_valid;
alter table public.matches add constraint matches_mode_valid check (mode in ('full','ot','chaos'));
update public.matches set mode = 'ot' where kind = 'showdown' and mode <> 'ot';
-- false when a challenge win gave no rank/gold (daily limit against the same player)
alter table public.matches add column if not exists rewarded boolean not null default true;
alter table public.matches add column if not exists boost int not null default 1;
-- Draws: each player's last "offer a draw" time; both within 30 seconds = the game ends as a draw
alter table public.matches add column if not exists p1_draw timestamptz;
alter table public.matches add column if not exists p2_draw timestamptz;
alter table public.matches add column if not exists drawn boolean not null default false;
-- Who pressed QUIT / closed the tab (concede_match); used by the quit-farming check
alter table public.matches add column if not exists conceded_by uuid;  -- 2 = settled during a 2x weekend

-- The game's clock: every day / weekend / season rule uses this time zone (US Central).
create or replace function public._game_tz() returns text language sql immutable as $$ select 'America/Chicago' $$;
-- Midnight today on the game's clock
create or replace function public._game_day_start() returns timestamptz language sql stable as $$
  select date_trunc('day', now() at time zone _game_tz()) at time zone _game_tz()
$$;

-- 2x rank weekends: from Friday 4 PM to Sunday midnight (game clock) every rank and gold
-- reward is doubled, and so is the rank you lose.
create or replace function public._boost(t timestamptz default now()) returns int language sql stable as $$
  select case
    when extract(isodow from t at time zone _game_tz()) in (6, 7) then 2
    when extract(isodow from t at time zone _game_tz()) = 5
     and extract(hour from t at time zone _game_tz()) >= 16 then 2
    else 1 end
$$;
revoke execute on function public._boost(timestamptz) from public, anon, authenticated;
alter table public.matches enable row level security;

drop policy if exists "players see their matches" on public.matches;
create policy "players see their matches" on public.matches
  for select to authenticated using (auth.uid() in (p1, p2));

revoke all on public.matches from anon, authenticated;
grant select on public.matches to authenticated;

-- ---------- Rank transfer ----------
-- Winner takes 10% of the loser's rank, +5% per 7 points of margin, max 40%,
-- rounded to a whole number and always at least 1. The loser never drops below 1.
-- The winner also gets 10 gold (online wins only; practice games never reach this).
-- Challenge (friend duel) wins pay the same, but only the first 3 wins against the same
-- player per day (game clock, resets at midnight); after that the game still counts as a win/loss with no rank or gold.
create or replace function public._settle(mid uuid, win uuid, lose uuid, margin int)
returns numeric language plpgsql security definer set search_path = public as $$
declare pct numeric; lrank integer; amt integer; lost integer; mkind text; mult int := _boost();
begin
  select kind into mkind from matches where id = mid;
  if mkind = 'challenge' and (
    select count(*) from matches
     where id <> mid and kind = 'challenge' and status = 'finished' and rewarded and winner = win
       and lose in (p1, p2) and finished_at >= _game_day_start()) >= 3 then
    update profiles set losses = losses + 1 where id = lose;
    update profiles set wins = wins + 1 where id = win;
    update matches set status = 'finished', winner = win, rank_moved = 0, rank_lost = 0, rewarded = false, finished_at = now() where id = mid;
    perform _cheat_check(mid);
    return 0;
  end if;
  pct := least(0.10 + 0.05 * floor(greatest(margin, 0) / 7.0), 0.40);
  select rank into lrank from profiles where id = lose for update;
  amt := greatest(1, round(lrank * pct))::integer * mult;   -- 2x weekends double it
  lost := least(amt, greatest(lrank - 1, 0));
  update profiles set rank = rank - lost, losses = losses + 1 where id = lose;
  update profiles set rank = rank + amt, wins = wins + 1, gold = gold + 10 * mult where id = win;
  update matches set status = 'finished', winner = win, rank_moved = amt, rank_lost = lost, boost = mult, finished_at = now() where id = mid;
  perform _xmas_win(win);  -- Christmas pass tier + sword upgrade (defined at the end of this file)
  perform _cheat_check(mid); -- quit farming / alt account alerts for the admin (only alerts, nothing else happens)
  return amt;
end $$;
revoke execute on function public._settle(uuid, uuid, uuid, int) from public, anon, authenticated;

create or replace function public._result(mid uuid)
returns json language sql security definer set search_path = public as $$
  select json_build_object(
    'winner', m.winner, 'amount', coalesce(m.rank_moved, 0), 'lost', coalesce(m.rank_lost, m.rank_moved, 0),
    'p1', m.p1, 'p2', m.p2, 'p1_score', m.p1_score, 'p2_score', m.p2_score,
    'p1_rank', (select rank from profiles where id = m.p1),
    'p2_rank', (select rank from profiles where id = m.p2),
    'gold', case when m.winner is null or not m.rewarded then 0 else 10 * coalesce(m.boost, 1) end,
    'boost', coalesce(m.boost, 1),
    'kind', m.kind, 'capped', not m.rewarded and not m.drawn, 'drawn', m.drawn)
  from matches m where m.id = mid;
$$;
revoke execute on function public._result(uuid) from public, anon, authenticated;

-- Called repeatedly while a player waits in the queue. Returns a match id once paired.
-- qmode 'full' = PLAY (a whole game), 'ot' = OT Showdown, 'chaos' = Weather Chaos.
drop function if exists public.find_match();
create or replace function public.find_match(qmode text default 'full')
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); other uuid; mid uuid; mkind text;
begin
  if qmode is null or qmode not in ('full', 'ot', 'chaos') then raise exception 'BAD MODE'; end if;
  mkind := case when qmode = 'ot' then 'showdown' else 'ranked' end;
  if me is null then raise exception 'not signed in'; end if;
  if _is_banned(me) then raise exception 'YOU ARE BANNED FROM RANKED GAMES'; end if;
  perform pg_advisory_xact_lock(424242);
  perform _settle_stale();

  -- Did someone already pair with me?
  select id into mid from matches
   where status = 'active' and kind = mkind and mode = qmode and created_at > now() - interval '60 seconds'
     and ((p1 = me and not p1_joined) or (p2 = me and not p2_joined))
   order by created_at desc limit 1;
  if mid is not null then
    update matches set p1_joined = true where id = mid and p1 = me;
    update matches set p2_joined = true where id = mid and p2 = me;
    delete from match_queue where user_id = me;
    return mid;
  end if;

  delete from match_queue where last_seen < now() - interval '10 seconds';
  insert into match_queue (user_id, mode) values (me, qmode)
    on conflict (user_id) do update set last_seen = now(),
      joined_at = case when match_queue.mode = excluded.mode then match_queue.joined_at else now() end,
      mode = excluded.mode;

  select user_id into other from match_queue
   where user_id <> me and mode = qmode order by joined_at limit 1;
  if other is null then return null; end if;

  -- The player who waited longest is p1: the host who calls the coin toss.
  insert into matches (p1, p2, p1_joined, p2_joined, kind, mode) values (other, me, false, true, mkind, qmode)
    returning id into mid;
  delete from match_queue where user_id in (me, other);
  return mid;
end $$;

create or replace function public.leave_queue()
returns void language sql security definer set search_path = public as $$
  delete from match_queue where user_id = auth.uid();
$$;

-- Both players call this every few seconds during a match. The host also reports the live score.
create or replace function public.match_heartbeat(mid uuid, s1 int default null, s2 int default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  update matches set p1_seen = now(),
         p1_score = coalesce(s1, p1_score), p2_score = coalesce(s2, p2_score)
   where id = mid and p1 = auth.uid() and status = 'active';
  update matches set p2_seen = now() where id = mid and p2 = auth.uid() and status = 'active';
end $$;

-- The host reports the final score.
create or replace function public.finish_match(mid uuid, s1 int, s2 int)
returns json language plpgsql security definer set search_path = public as $$
declare m matches;
begin
  select * into m from matches where id = mid for update;
  if m.id is null or m.p1 <> auth.uid() then raise exception 'not allowed'; end if;
  if m.status = 'active' then
    update matches set p1_score = s1, p2_score = s2 where id = mid;
    if s1 > s2 then perform _settle(mid, m.p1, m.p2, s1 - s2);
    elsif s2 > s1 then perform _settle(mid, m.p2, m.p1, s2 - s1);
    else update matches set status = 'finished', rank_moved = 0, finished_at = now() where id = mid;
    end if;
  end if;
  return _result(mid);
end $$;

-- A player quits: the opponent wins by the current margin (at least 10%).
create or replace function public.concede_match(mid uuid)
returns json language plpgsql security definer set search_path = public as $$
declare m matches; me uuid := auth.uid();
begin
  select * into m from matches where id = mid for update;
  if m.id is null or me not in (m.p1, m.p2) then raise exception 'not allowed'; end if;
  if m.status = 'active' then
    update matches set conceded_by = me where id = mid;
    if me = m.p1 then perform _settle(mid, m.p2, m.p1, m.p2_score - m.p1_score);
    else perform _settle(mid, m.p1, m.p2, m.p1_score - m.p2_score);
    end if;
  end if;
  return _result(mid);
end $$;

-- Offer (or accept) a draw. When both players have offered within 30 seconds the game ends:
-- no rank, gold, win or loss for either player. Returns the result once it's a draw, else null.
create or replace function public.offer_draw(mid uuid)
returns json language plpgsql security definer set search_path = public as $$
declare m matches; me uuid := auth.uid(); theirs timestamptz;
begin
  select * into m from matches where id = mid for update;
  if m.id is null or me not in (m.p1, m.p2) then raise exception 'not allowed'; end if;
  if m.status <> 'active' then return _result(mid); end if;
  if me = m.p1 then update matches set p1_draw = now() where id = mid; theirs := m.p2_draw;
  else update matches set p2_draw = now() where id = mid; theirs := m.p1_draw;
  end if;
  if theirs is null or theirs < now() - interval '30 seconds' then return null; end if;
  update matches set status = 'finished', winner = null, rank_moved = 0, rank_lost = 0, rewarded = false,
         drawn = true, finished_at = now() where id = mid;
  return _result(mid);
end $$;
revoke execute on function public.offer_draw(uuid) from public, anon;
grant execute on function public.offer_draw(uuid) to authenticated;

-- The opponent disappeared (no heartbeat for 20+ seconds): claim the win.
create or replace function public.claim_forfeit(mid uuid)
returns json language plpgsql security definer set search_path = public as $$
declare m matches; me uuid := auth.uid(); opp_seen timestamptz;
begin
  select * into m from matches where id = mid for update;
  if m.id is null or me not in (m.p1, m.p2) then raise exception 'not allowed'; end if;
  if m.status = 'active' then
    opp_seen := case when me = m.p1 then m.p2_seen else m.p1_seen end;
    -- 45 seconds: a short freeze or switching apps for a moment doesn't lose the game
    if opp_seen > now() - interval '45 seconds' then raise exception 'opponent still connected'; end if;
    if me = m.p1 then perform _settle(mid, m.p1, m.p2, m.p1_score - m.p2_score);
    else perform _settle(mid, m.p2, m.p1, m.p2_score - m.p1_score);
    end if;
  end if;
  return _result(mid);
end $$;

-- ---------- Challenge a friend (duels) ----------
-- A challenge lasts 30 seconds. The other player sees a popup and answers YES or NO.
-- YES creates a 'challenge' match: the challenger hosts and calls the coin toss.
create table if not exists public.challenges (
  id          uuid primary key default gen_random_uuid(),
  from_id     uuid not null references public.profiles(id) on delete cascade,
  to_id       uuid not null references public.profiles(id) on delete cascade,
  from_name   text not null,
  to_name     text not null,
  status      text not null default 'pending' check (status in ('pending','accepted','declined','cancelled')),
  match_id    uuid references public.matches(id) on delete set null,
  created_at  timestamptz not null default now()
);
-- The game mode the challenger picked ('full', 'ot' or 'chaos'). The popup shows it.
alter table public.challenges add column if not exists mode text not null default 'full';
alter table public.challenges drop constraint if exists challenges_mode_valid;
alter table public.challenges add constraint challenges_mode_valid check (mode in ('full','ot','chaos'));
create index if not exists challenges_to_idx on public.challenges (to_id, created_at desc);
create index if not exists challenges_from_idx on public.challenges (from_id, created_at desc);
alter table public.challenges enable row level security;
drop policy if exists "players see their challenges" on public.challenges;
create policy "players see their challenges" on public.challenges
  for select to authenticated using (auth.uid() in (from_id, to_id));
revoke all on public.challenges from anon, authenticated;
grant select on public.challenges to authenticated;

-- Live popups: send new challenges and answers to the players' browsers
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'challenges') then
    execute 'alter publication supabase_realtime add table public.challenges';
  end if;
end $$;

-- Is this player in an online game right now? (seen in the last 20 seconds)
create or replace function public._in_game(uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from matches where status = 'active' and (
    (p1 = uid and p1_seen > now() - interval '20 seconds') or (p2 = uid and p2_seen > now() - interval '20 seconds')));
$$;
revoke execute on function public._in_game(uuid) from public, anon, authenticated;

-- Send a challenge by username (or display name) in a game mode. Returns the challenge id.
drop function if exists public.send_challenge(text);
create or replace function public.send_challenge(target text, gmode text default 'full')
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); mine profiles; them profiles; cid uuid;
begin
  if me is null then raise exception 'not signed in'; end if;
  if gmode is null or gmode not in ('full', 'ot', 'chaos') then raise exception 'BAD MODE'; end if;
  select * into mine from profiles where id = me;
  if _is_banned(me) then raise exception 'BANNED PLAYERS CAN''T CHALLENGE'; end if;
  target := btrim(coalesce(target, ''));
  if target = '' then raise exception 'TYPE A USERNAME'; end if;
  select * into them from profiles where lower(username) = lower(target);
  if them.id is null then select * into them from profiles where lower(display_name) = lower(target); end if;
  if them.id is null then raise exception 'NO PLAYER NAMED %', upper(target); end if;
  if them.id = me then raise exception 'YOU CAN''T CHALLENGE YOURSELF'; end if;
  if _is_banned(them.id) then raise exception '% CAN''T PLAY RIGHT NOW', upper(them.username); end if;
  perform _settle_stale();
  if _in_game(them.id) then raise exception '% IS IN A GAME. TRY AGAIN SOON', upper(them.username); end if;
  if exists (select 1 from challenges where from_id = me and created_at > now() - interval '3 seconds') then
    raise exception 'SLOW DOWN';
  end if;
  -- One challenge at a time: sending a new one cancels your old one
  update challenges set status = 'cancelled' where from_id = me and status = 'pending';
  insert into challenges (from_id, to_id, from_name, to_name, mode)
    values (me, them.id, mine.username, them.username, gmode) returning id into cid;
  delete from challenges where created_at < now() - interval '1 day';
  return cid;
end $$;

-- Answer a challenge. YES returns the new match id.
create or replace function public.respond_challenge(cid uuid, accept boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); c challenges; mid uuid;
begin
  select * into c from challenges where id = cid for update;
  if c.id is null or c.to_id <> me then raise exception 'not allowed'; end if;
  if c.status <> 'pending' then raise exception 'THAT CHALLENGE WAS CANCELLED'; end if;
  if c.created_at < now() - interval '32 seconds' then
    update challenges set status = 'cancelled' where id = cid;
    raise exception 'THAT CHALLENGE EXPIRED';
  end if;
  if not accept then
    update challenges set status = 'declined' where id = cid;
    return null;
  end if;
  if _is_banned(me) then raise exception 'BANNED PLAYERS CAN''T PLAY'; end if;
  if _is_banned(c.from_id) then raise exception 'THAT PLAYER CAN''T PLAY RIGHT NOW'; end if;
  insert into matches (p1, p2, p1_joined, p2_joined, kind, mode) values (c.from_id, me, true, true, 'challenge', c.mode)
    returning id into mid;
  update challenges set status = 'accepted', match_id = mid where id = cid;
  -- Neither player should get paired by the PLAY queue now
  delete from match_queue where user_id in (me, c.from_id);
  update challenges set status = 'cancelled' where status = 'pending' and id <> cid and (from_id in (me, c.from_id) or to_id in (me, c.from_id));
  return mid;
end $$;

create or replace function public.cancel_challenge(cid uuid)
returns void language sql security definer set search_path = public as $$
  update challenges set status = 'cancelled' where id = cid and from_id = auth.uid() and status = 'pending';
$$;

revoke execute on function public.send_challenge(text, text) from public, anon;
revoke execute on function public.respond_challenge(uuid, boolean) from public, anon;
revoke execute on function public.cancel_challenge(uuid) from public, anon;
grant execute on function public.send_challenge(text, text) to authenticated;
grant execute on function public.respond_challenge(uuid, boolean) to authenticated;
grant execute on function public.cancel_challenge(uuid) to authenticated;

-- ---------- Chat (global chat on the menu, game chat in online matches) ----------
-- channel is 'global' or a match id. Messages can only be sent through send_chat().
create table if not exists public.chat_messages (
  id          bigserial primary key,
  channel     text not null,
  user_id     uuid references public.profiles(id) on delete set null,
  name        text not null,
  body        text not null check (char_length(body) between 1 and 300),
  kind        text not null default 'chat' check (kind in ('chat','system')),
  target      uuid,           -- for system notices: the player who was warned/banned
  is_admin    boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists chat_messages_channel_id on public.chat_messages (channel, id desc);
create index if not exists chat_messages_user_time on public.chat_messages (user_id, created_at desc);
alter table public.chat_messages enable row level security;

drop policy if exists "players read their chats" on public.chat_messages;
create policy "players read their chats" on public.chat_messages
  for select to authenticated using (
    channel = 'global'
    or exists (select 1 from public.matches m where m.id::text = channel and auth.uid() in (m.p1, m.p2)));

revoke all on public.chat_messages from anon, authenticated;
grant select on public.chat_messages to authenticated;
-- Only AcaciaBoat_'s messages keep the ADMIN tag (clears it from anyone else's old messages)
update public.chat_messages m set is_admin = false
 where m.is_admin and not exists (select 1 from public.profiles p where p.id = m.user_id and lower(p.username) = public._admin_username());

-- Live updates: add the table to Supabase Realtime (skipped if already added)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_messages') then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
end $$;

-- Bad words become ###
create or replace function public._clean_chat(t text) returns text language plpgsql immutable as $$
declare
  pats text[] := array[
    '\w*f+[uv*@]+c+k+\w*', '\mf+[u*]+k+\w*', '\mf+[*]+\w*k\w*', '\mw+t+f+\M', '\ms+t+f+u+\M',
    '\w*s+h+[i1!*]+t+\w*', '\mb+[i1!*]+t+c+h+\w*', '\w*a+s+s+h+[o0]+l+e+\w*', '\ma+s+s+(es|hat|wipe)?\M',
    '\mbastards?\M', '\mdamn\w*', '\mhell\M', '\mpiss\w*', '\md+[i1!]+c+k+(s|head|heads)?\M',
    '\mc+[o0]+c+k+(s|sucker|suckers)?\M', '\w*p+u+s+s+y+\w*', '\mc+u+n+t+s?\M', '\mwh[o0]res?\M',
    '\msl+u+t+s?\M', '\mtits?\M', '\mboobs?\M', '\mpenis\w*', '\mvagina\w*', '\mdildo\w*', '\mporn\w*',
    '\w*n+[i1!*]+g{2,}\w*', '\mn+[i1!]+g+(a|ah|as|az|er|ers|uh)\M', '\mf+[a@]+g+(s|got|gots|gy)?\M',
    '\mretard(s|ed)?\M', '\mkys\M', '\mkill yourself\M', '\mrapist\w*', '\mrape\w*', '\mchinks?\M',
    '\mspics?\M', '\mkikes?\M', '\mtrann(y|ies)\M', '\mwh[o0]r(e|es)\M'
  ];
  p text;
begin
  foreach p in array pats loop
    t := regexp_replace(t, p, '###', 'gi');
  end loop;
  return t;
end $$;

-- ---------- Chat flags (admin panel FLAGS tab) ----------
-- send_chat() flags a player for bad words (the real message is kept here, only the admin can
-- read it) or for spam: 10+ messages in 30 seconds. A spam burst stays one flag that keeps
-- counting while it goes on (msgs, first_at -> last_at), so "20 in 40 seconds" shows as one flag.
-- Flags only tell the admin: nothing happens to the player automatically.
create table if not exists public.chat_flags (
  id         bigserial primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  kind       text not null check (kind in ('spam', 'words')),
  channel    text not null,
  body       text not null,            -- words: what they really typed; spam: their latest message
  msgs       int not null default 1,   -- spam: messages in the burst
  first_at   timestamptz not null default now(),
  last_at    timestamptz not null default now(),
  seen       boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists chat_flags_new on public.chat_flags (id desc);
create index if not exists chat_flags_user on public.chat_flags (user_id, kind, last_at desc);
alter table public.chat_flags enable row level security;
revoke all on public.chat_flags from anon, authenticated; -- read through admin_flags() only

-- ---------- ALERTS (admin panel ALERTS tab; the flags above plus the cheat checks) ----------
-- kinds: spam (5+ messages in 10 seconds, or the same message 3 times: auto-muted for 5 minutes),
-- words (3+ bad-word messages in a day), caps (3+ all-caps / flooding messages in a day),
-- quitfarm (someone keeps quitting to the same player in under 2 minutes),
-- alt (a new account that has only ever played this one player).
-- handled = the admin warned/banned the player (or pressed DISMISS): the alert goes away until
-- the player gets flagged again (then a NEW alert starts).
alter table public.chat_flags add column if not exists handled boolean not null default false;
alter table public.chat_flags add column if not exists other_id uuid references public.profiles(id) on delete cascade;
alter table public.chat_flags drop constraint if exists chat_flags_kind_check;
alter table public.chat_flags add constraint chat_flags_kind_check check (kind in ('spam', 'words', 'caps', 'quitfarm', 'alt'));

-- Adds to the player's open alert of that kind, or starts a new one
create or replace function public._flag(uid uuid, k text, ch text, b text, other uuid default null, cnt int default null)
returns void language plpgsql security definer set search_path = public as $$
declare fid bigint;
begin
  select f.id into fid from chat_flags f
   where f.user_id = uid and f.kind = k and not f.handled and f.other_id is not distinct from other
     and case when k in ('words', 'caps') then f.created_at >= _game_day_start()
              when k = 'spam' then f.last_at > now() - interval '10 minutes'
              else f.last_at > now() - interval '7 days' end
   order by f.id desc limit 1;
  if fid is null then
    insert into chat_flags (user_id, kind, channel, body, msgs, other_id) values (uid, k, ch, left(b, 300), coalesce(cnt, 1), other);
  else
    update chat_flags set msgs = coalesce(cnt, msgs + 1), last_at = now(), channel = ch,
           body = case when k in ('words', 'caps') then left(b || '  |  ' || body, 300) else left(b, 300) end,
           seen = case when k = 'alt' then seen else false end
     where id = fid;
  end if;
end $$;
revoke execute on function public._flag(uuid, text, text, text, uuid, int) from public, anon, authenticated;

-- Runs after every online game ends (from _settle). Only tells the admin; rewards still pay.
create or replace function public._cheat_check(mid uuid)
returns void language plpgsql security definer set search_path = public as $$
declare m matches; lose uuid; n int; games int; opps int; lost int; lname text; lnew boolean;
begin
  select * into m from matches where id = mid;
  if m.id is null or m.winner is null then return; end if;
  lose := case when m.winner = m.p1 then m.p2 else m.p1 end;
  select display_name, created_at > now() - interval '7 days' into lname, lnew from profiles where id = lose;
  -- Quit farming: the loser quit in under 2 minutes, 2+ times in 24 hours, to the same winner
  if m.conceded_by = lose and m.finished_at - m.created_at < interval '2 minutes' then
    select count(*) into n from matches
     where status = 'finished' and winner = m.winner and conceded_by = lose
       and finished_at > now() - interval '24 hours' and finished_at - created_at < interval '2 minutes';
    if n >= 2 then
      perform _flag(m.winner, 'quitfarm', 'game',
        upper(lname) || ' QUIT ' || n || ' GAMES TO THEM IN UNDER 2 MINUTES (LAST 24 HOURS)', lose, n);
    end if;
  end if;
  -- Alt account: a new account (under 7 days old) whose 3+ games were all against this one player
  if lnew then
    select count(*), count(distinct case when p1 = lose then p2 else p1 end), count(*) filter (where winner is distinct from lose)
      into games, opps, lost
      from matches where status = 'finished' and lose in (p1, p2);
    if games >= 3 and opps = 1 then
      perform _flag(m.winner, 'alt', 'game',
        'NEW ACCOUNT ' || upper(lname) || ' HAS ONLY EVER PLAYED THEM: ' || games || ' GAMES, LOST ' || lost, lose, games);
    end if;
  end if;
end $$;
revoke execute on function public._cheat_check(uuid) from public, anon, authenticated;

create or replace function public.send_chat(ch text, msg text)
returns void language plpgsql security definer set search_path = public as $$
declare me profiles; left_min int; n int; rep int; letters text; cleaned text;
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null then raise exception 'not signed in'; end if;
  if _is_banned(me.id) then raise exception 'BANNED PLAYERS CAN''T CHAT'; end if;
  if me.muted_until > now() then
    left_min := ceil(extract(epoch from (me.muted_until - now())) / 60.0);
    raise exception 'YOU ARE WARNED. YOU CAN CHAT AGAIN IN % MIN', left_min;
  end if;
  if ch is null or (ch <> 'global' and not exists (
       select 1 from matches m where m.id::text = ch and me.id in (m.p1, m.p2))
     and not exists (select 1 from team_matches t where t.id::text = ch and (me.id = any(t.a_ids) or me.id = any(t.b_ids)))
     and ch is distinct from 'party-' || (select pm.party_id::text from party_members pm where pm.user_id = me.id)) then
    raise exception 'not allowed';
  end if;
  msg := btrim(regexp_replace(coalesce(msg, ''), '\s+', ' ', 'g'));
  if char_length(msg) = 0 then return; end if;
  if char_length(msg) > 200 then raise exception 'MESSAGE TOO LONG (200 MAX)'; end if;
  if exists (select 1 from chat_messages where user_id = me.id and created_at > now() - interval '1 second') then
    raise exception 'SLOW DOWN';
  end if;
  cleaned := _clean_chat(msg);
  insert into chat_messages (channel, user_id, name, body, is_admin)
  values (ch, me.id, me.display_name, cleaned, me.is_admin and lower(me.username) = _admin_username());
  -- Alerts for the admin (never for the admin's own messages)
  if lower(me.username) <> _admin_username() then
    -- bad words: the real message is kept for the admin; it becomes an alert at 3 in a day
    if cleaned <> msg then perform _flag(me.id, 'words', ch, msg); end if;
    -- all caps (12+ letters, no lowercase) or flooding (the same character 10+ times in a row)
    letters := regexp_replace(msg, '[^A-Za-z]', '', 'g');
    if (char_length(letters) >= 12 and letters = upper(letters)) or msg ~ '(.)\1{9,}' then
      perform _flag(me.id, 'caps', ch, msg);
    end if;
    -- spam: 5+ messages in 10 seconds, or the same message 3 times in a row (2 minutes) = muted 5 minutes
    select count(*) into n from chat_messages
     where user_id = me.id and kind = 'chat' and created_at > now() - interval '10 seconds';
    select count(*) into rep from (select body from chat_messages
      where user_id = me.id and kind = 'chat' and created_at > now() - interval '2 minutes' order by id desc limit 3) x
     where x.body = cleaned;
    if n >= 5 or rep >= 3 then
      perform _flag(me.id, 'spam', ch, case when rep >= 3 then 'SAME MESSAGE 3 TIMES: ' else '' end || msg, null,
                    case when rep >= 3 then null else n end);
      update profiles set muted_until = greatest(coalesce(muted_until, now()), now() + interval '5 minutes') where id = me.id;
      insert into mod_notices (user_id, kind, minutes, reason, note, auto)
      values (me.id, 'warn', 5, 'SPAMMING', 'THE GAME MUTED YOU AUTOMATICALLY FOR SENDING TOO MANY MESSAGES.', true);
    end if;
    if random() < 0.02 then perform _mod_cleanup(); end if;
  end if;
  -- Keep the table small: forget messages older than a week now and then
  if random() < 0.02 then delete from chat_messages where created_at < now() - interval '7 days'; end if;
end $$;
revoke execute on function public.send_chat(text, text) from public, anon;
grant execute on function public.send_chat(text, text) to authenticated;

-- ---------- Admin panel (AcaciaBoat_ only) ----------
create or replace function public._is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin and lower(username) = _admin_username() from profiles where id = auth.uid()), false);
$$;

create or replace function public.admin_set_rank(uid uuid, new_rank int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'not allowed'; end if;
  if new_rank is null or new_rank < 1 then raise exception 'RANK MUST BE AT LEAST 1'; end if;
  update profiles set rank = new_rank where id = uid;
end $$;

create or replace function public.admin_set_gold(uid uuid, amount int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'not allowed'; end if;
  if amount is null or amount < 0 then raise exception 'GOLD MUST BE 0 OR MORE'; end if;
  update profiles set gold = amount where id = uid;
end $$;
revoke execute on function public.admin_set_gold(uuid, int) from public, anon;
grant execute on function public.admin_set_gold(uuid, int) to authenticated;

create or replace function public.admin_rename(uid uuid, new_name text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'not allowed'; end if;
  new_name := btrim(new_name);
  if char_length(coalesce(new_name, '')) not between 1 and 16 then raise exception 'NAME: 1-16 CHARACTERS'; end if;
  if exists (select 1 from profiles where lower(display_name) = lower(new_name) and id <> uid) then
    raise exception 'THAT NAME IS TAKEN';
  end if;
  update profiles set display_name = new_name where id = uid;
end $$;

-- "5 minutes", "1 hour", "2 days", "90 minutes"
create or replace function public._dur_text(mins int) returns text language sql immutable as $$
  select case
    when mins % 1440 = 0 then (mins / 1440) || case when mins = 1440 then ' day' else ' days' end
    when mins % 60 = 0 then (mins / 60) || case when mins = 60 then ' hour' else ' hours' end
    else mins || case when mins = 1 then ' minute' else ' minutes' end
  end;
$$;

-- Posts a notice like "AcaciaBoat_ has warned Bob for 5 minutes." to global chat
create or replace function public._announce(body text, target uuid)
returns void language sql security definer set search_path = public as $$
  insert into chat_messages (channel, user_id, name, body, kind, target, is_admin)
  values ('global', null, 'SYSTEM', body, 'system', target, false);
$$;
revoke execute on function public._announce(text, uuid) from public, anon, authenticated;

-- Ban: minutes = null (or 0) means permanent. ban = false lifts any ban.
-- Why a player was warned or banned, and an optional message from the admin. Only that player
-- (and the admin) can read it: the game shows "MUTED FOR 5 MINUTES BECAUSE OF SPAMMING".
create table if not exists public.mod_notices (
  id         bigserial primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  kind       text not null check (kind in ('warn', 'ban')),
  minutes    int,                 -- null = permanent ban
  reason     text check (char_length(reason) <= 60),
  note       text check (char_length(note) <= 300),
  created_at timestamptz not null default now()
);
create index if not exists mod_notices_user on public.mod_notices (user_id, id desc);
-- the game's own 5-minute spam mutes (not the admin's), so they don't count as "warned this month"
alter table public.mod_notices add column if not exists auto boolean not null default false;
alter table public.mod_notices enable row level security;
drop policy if exists "players read their notices" on public.mod_notices;
create policy "players read their notices" on public.mod_notices
  for select to authenticated using (user_id = auth.uid() or public._is_admin());
revoke all on public.mod_notices from anon, authenticated;
grant select on public.mod_notices to authenticated;

create or replace function public._mod_notice(uid uuid, k text, minutes int, reason text, note text)
returns void language sql security definer set search_path = public as $$
  insert into mod_notices (user_id, kind, minutes, reason, note)
  values (uid, k, nullif(minutes, 0), nullif(left(btrim(coalesce(reason, '')), 60), ''), nullif(left(btrim(coalesce(note, '')), 300), ''));
$$;
revoke execute on function public._mod_notice(uuid, text, int, text, text) from public, anon, authenticated;

-- Warnings older than a month are deleted (and so are alerts older than a month)
create or replace function public._mod_cleanup()
returns void language sql security definer set search_path = public as $$
  delete from mod_notices where kind = 'warn' and created_at < now() - interval '30 days';
  delete from chat_flags where last_at < now() - interval '30 days';
$$;
revoke execute on function public._mod_cleanup() from public, anon, authenticated;
-- Warning or banning a player clears their open alerts (they come back only if they get flagged again)
create or replace function public._alerts_handled(uid uuid)
returns void language sql security definer set search_path = public as $$
  update chat_flags set handled = true, seen = true where not handled and (user_id = uid or other_id = uid);
$$;
revoke execute on function public._alerts_handled(uuid) from public, anon, authenticated;

drop function if exists public.admin_set_banned(uuid, boolean);
drop function if exists public.admin_set_banned(uuid, boolean, int);
create or replace function public.admin_set_banned(uid uuid, ban boolean, minutes int default null, reason text default null, note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare admin_name text; who text;
begin
  if not _is_admin() then raise exception 'not allowed'; end if;
  if uid = auth.uid() then raise exception 'YOU CANNOT BAN YOURSELF'; end if;
  if minutes is not null and minutes < 0 then raise exception 'MINUTES MUST BE 0 OR MORE'; end if;
  if minutes > 525600 then raise exception 'MAX IS 525600 MINUTES (1 YEAR). LEAVE IT BLANK FOR PERMANENT'; end if;
  select username into admin_name from profiles where id = auth.uid();
  select display_name into who from profiles where id = uid;
  if who is null then raise exception 'PLAYER NOT FOUND'; end if;
  if not ban then
    update profiles set banned = false, banned_until = null where id = uid;
    perform _announce(admin_name || ' has unbanned ' || who || '.', uid);
  elsif coalesce(minutes, 0) = 0 then
    update profiles set banned = true, banned_until = null where id = uid;
    delete from match_queue where user_id = uid;
    perform _mod_notice(uid, 'ban', null, reason, note);
    perform _alerts_handled(uid);
    perform _announce(admin_name || ' has banned ' || who || ' permanently.', uid);
  else
    update profiles set banned = false, banned_until = now() + make_interval(mins => minutes) where id = uid;
    delete from match_queue where user_id = uid;
    perform _mod_notice(uid, 'ban', minutes, reason, note);
    perform _alerts_handled(uid);
    perform _announce(admin_name || ' has banned ' || who || ' for ' || _dur_text(minutes) || '.', uid);
  end if;
end $$;

-- Warn: the player can't type in chat for that many minutes. minutes = 0 lifts the warn.
drop function if exists public.admin_warn(uuid, int);
create or replace function public.admin_warn(uid uuid, minutes int, reason text default null, note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare admin_name text; who text;
begin
  if not _is_admin() then raise exception 'not allowed'; end if;
  if uid = auth.uid() then raise exception 'YOU CANNOT WARN YOURSELF'; end if;
  if minutes is null or minutes < 0 or minutes > 525600 then raise exception 'MINUTES: 1 TO 525600'; end if;
  select username into admin_name from profiles where id = auth.uid();
  select display_name into who from profiles where id = uid;
  if who is null then raise exception 'PLAYER NOT FOUND'; end if;
  if minutes = 0 then
    update profiles set muted_until = null where id = uid;
  else
    update profiles set muted_until = now() + make_interval(mins => minutes) where id = uid;
    perform _mod_notice(uid, 'warn', minutes, reason, note);
    perform _alerts_handled(uid);
    perform _announce(admin_name || ' has warned ' || who || ' for ' || _dur_text(minutes) || '.', uid);
  end if;
end $$;

revoke execute on function public._is_admin() from public, anon;
revoke execute on function public.admin_set_rank(uuid, int) from public, anon;
revoke execute on function public.admin_rename(uuid, text) from public, anon;
revoke execute on function public.admin_set_banned(uuid, boolean, int, text, text) from public, anon;
revoke execute on function public.admin_warn(uuid, int, text, text) from public, anon;
grant execute on function public._is_admin() to authenticated;
grant execute on function public.admin_set_rank(uuid, int) to authenticated;
grant execute on function public.admin_rename(uuid, text) to authenticated;
grant execute on function public.admin_set_banned(uuid, boolean, int, text, text) to authenticated;
grant execute on function public.admin_warn(uuid, int, text, text) to authenticated;

-- Is this alert showing? (open, and bad words / caps only after 3 in a day)
create or replace function public._alert_open(f chat_flags) returns boolean language sql immutable as $$
  select not f.handled and (f.kind not in ('words', 'caps') or f.msgs >= 3)
$$;
-- ALERTS tab: open alerts, newest first, with the player's warn/ban state and how many times the
-- admin warned / banned them in the last month (so one alert shows instead of a new popup each time)
drop function if exists public.admin_flags();
create or replace function public.admin_flags()
returns table (id bigint, user_id uuid, username text, display_name text, kind text, channel text, body text,
               msgs int, secs int, created_at timestamptz, last_at timestamptz, seen boolean,
               muted_until timestamptz, banned boolean, banned_until timestamptz,
               other_id uuid, other_name text, warns_month int, bans_month int)
language plpgsql security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'not allowed'; end if;
  perform _mod_cleanup();
  return query
    select f.id, f.user_id, p.username, p.display_name, f.kind, f.channel, f.body, f.msgs,
           greatest(1, ceil(extract(epoch from (f.last_at - f.first_at)))::int), f.created_at, f.last_at, f.seen,
           p.muted_until, p.banned, p.banned_until,
           f.other_id, (select o.display_name from profiles o where o.id = f.other_id),
           (select count(*) from mod_notices n where n.user_id = f.user_id and n.kind = 'warn' and not n.auto and n.created_at > now() - interval '30 days')::int,
           (select count(*) from mod_notices n where n.user_id = f.user_id and n.kind = 'ban' and n.created_at > now() - interval '30 days')::int
      from chat_flags f join profiles p on p.id = f.user_id
     where _alert_open(f)
     order by f.last_at desc
     limit 200;
end $$;
-- How many alerts the admin hasn't looked at yet (red number on ADMIN and the ALERTS tab)
create or replace function public.admin_new_flags()
returns int language plpgsql stable security definer set search_path = public as $$
begin
  if not _is_admin() then return 0; end if;
  return (select count(*) from chat_flags f where not f.seen and _alert_open(f));
end $$;
-- DISMISS: the alert goes away (a new one starts if the player gets flagged again)
create or replace function public.admin_dismiss_flag(fid bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'not allowed'; end if;
  update chat_flags set handled = true, seen = true where id = fid;
end $$;
revoke execute on function public.admin_dismiss_flag(bigint) from public, anon;
grant execute on function public.admin_dismiss_flag(bigint) to authenticated;
-- Opening the FLAGS tab marks everything as seen
create or replace function public.admin_flags_seen()
returns void language plpgsql security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'not allowed'; end if;
  update chat_flags set seen = true where not seen;
end $$;
revoke execute on function public.admin_flags() from public, anon;
revoke execute on function public.admin_new_flags() from public, anon;
revoke execute on function public.admin_flags_seen() from public, anon;
grant execute on function public.admin_flags() to authenticated;
grant execute on function public.admin_new_flags() to authenticated;
grant execute on function public.admin_flags_seen() to authenticated;

revoke execute on function public.find_match(text) from public, anon;
revoke execute on function public.leave_queue() from public, anon;
revoke execute on function public.match_heartbeat(uuid, int, int) from public, anon;
revoke execute on function public.finish_match(uuid, int, int) from public, anon;
revoke execute on function public.concede_match(uuid) from public, anon;
revoke execute on function public.claim_forfeit(uuid) from public, anon;
grant execute on function public.find_match(text) to authenticated;
grant execute on function public.leave_queue() to authenticated;
grant execute on function public.match_heartbeat(uuid, int, int) to authenticated;
grant execute on function public.finish_match(uuid, int, int) to authenticated;
grant execute on function public.concede_match(uuid) to authenticated;
grant execute on function public.claim_forfeit(uuid) to authenticated;

-- ============================================================
-- The admin is always the player with username AcaciaBoat_.
-- Sign up with that username in the game to get the ADMIN button.
-- ============================================================

-- ---------- Leaving a game early always counts as a loss ----------
-- QUIT and closing the tab call concede_match() right away. If BOTH players vanish
-- (nobody is left to claim the win), the game is settled here: whoever was seen last
-- wins and the other player loses rank, no matter what the score was.
create or replace function public._settle_stale()
returns void language plpgsql security definer set search_path = public as $$
declare m matches;
begin
  -- Very old leftovers (from before this rule existed) just close with no result
  update matches set status = 'finished', rank_moved = 0, rank_lost = 0, finished_at = now()
   where status = 'active' and created_at < now() - interval '6 hours';
  for m in select * from matches where status = 'active'
             and greatest(p1_seen, p2_seen) < now() - interval '60 seconds' for update skip locked loop
    if m.p1_seen >= m.p2_seen then perform _settle(m.id, m.p1, m.p2, 0);
    else perform _settle(m.id, m.p2, m.p1, 0);
    end if;
  end loop;
end $$;
revoke execute on function public._settle_stale() from public, anon, authenticated;

-- Called by the menu: settles abandoned games so nobody escapes a loss by leaving
create or replace function public.settle_abandoned()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return; end if;
  perform _settle_stale();
end $$;
revoke execute on function public.settle_abandoned() from public, anon;
grant execute on function public.settle_abandoned() to authenticated;

-- ---------- Shop: Neon skin pack ----------
-- Each neon skin is a glowing jersey/helmet color: 20 gold each, or 100 gold for the whole pack.
create or replace function public._neon_skins() returns text[] language sql immutable as $$
  select array['neon_red','neon_orange','neon_yellow','neon_green','neon_blue','neon_indigo','neon_violet','neon_black','neon_white']
$$;
-- Hero skins: full costumes (jersey + helmet), 50 gold each. Web Slinger, Iron Titan, Claw, Thunder God,
-- Merc, Green Brute, Star Shield.
create or replace function public._hero_skins() returns text[] language sql immutable as $$
  select array['hero_web','hero_iron','hero_claw','hero_thunder','hero_merc','hero_brute','hero_shield']
$$;
-- Super heroes on sale? false = taken out of the shop for now. Change to true (and HEROES_ON_SALE
-- in src/constants.js) to bring them back.
create or replace function public._heroes_on_sale() returns boolean language sql immutable as $$ select true $$;
-- Earth Buddies and Food Fight on sale? false = out of the shop (owners keep theirs).
create or replace function public._earth_buddies_on_sale() returns boolean language sql immutable as $$ select false $$;
create or replace function public._food_on_sale() returns boolean language sql immutable as $$ select false $$;
-- Buddies. Earth Buddies are sold (50 gold each or all 7 in the Buddy pack, 'pack_buddy', 280 gold).
-- Water Buddies aren't sold anymore; owners keep wearing them. _buddy_skins() = every Buddy you can wear.
create or replace function public._water_buddies() returns text[] language sql immutable as $$
  select array['bd_water','bd_gold','bd_quack','bd_gummy','bd_galaxy','bd_gem','bd_holo']
$$;
create or replace function public._earth_buddies() returns text[] language sql immutable as $$
  select array['eb_earth','eb_gold','eb_quack','eb_gummy','eb_galaxy','eb_cube','eb_gem']
$$;
create or replace function public._buddy_skins() returns text[] language sql immutable as $$
  select _water_buddies() || _earth_buddies()
$$;
-- Sunset City: original beach-town characters, 50 gold each
create or replace function public._sunset_skins() returns text[] language sql immutable as $$
  select array['sn_boss','sn_queen']
$$;
-- DAILY SKINS (was the Airborne section): 50 gold each, but only the 3 in today's rotation can be bought.
-- The 2 Airborne paratroopers + the 3 ROUGE RAIDER skins. (The old 'pack_trooper' isn't sold anymore.)
-- The order matters: it's the rotation order (src/constants.js DAILY_POOL must match).
create or replace function public._trooper_skins() returns text[] language sql immutable as $$
  select array['rr_raider','at_soldier','rr_checker','at_gold','rr_gold','ds_strike','gt_trooper','gt_zombie','gt_pink']
$$;
-- BLOCK MINE EVENT items (see the BLOCK MINE EVENT section at the end): 2 free starter miners +
-- 8 trader skins, 4 balls (the free pickaxe + 3 trader balls), 3 capes
create or replace function public._bm_skins() returns text[] language sql immutable as $$
  select array['bm_pip','bm_dot','bm_drake','bm_lurker','bm_boneking','bm_golem','bm_shroom','bm_shambler','bm_cow','bm_sheep']
$$;
create or replace function public._bm_balls() returns text[] language sql immutable as $$
  select array['ball_pickaxe','ball_gem','ball_dyn','ball_magma','ball_boat']
$$;
create or replace function public._bm_capes() returns text[] language sql immutable as $$
  select array['cape_drake','cape_ore','cape_cave']
$$;
-- Today's 3 daily skins: day k (days since Jan 1 2026, game clock) shows pool[(3k + i) % 5]
-- The skins the DAILY SKINS shop picks from (must match DAILY_POOL in src/constants.js).
-- The Airborne skins (at_*) are out of the shop; people who bought them keep them.
-- = the 3 GRAVE TROOPER skins (Dec 2026; INITIAL STRIKE SPECIALIST left the shop, owners keep it)
create or replace function public._daily_pool() returns text[] language sql immutable as $$
  select array['gt_trooper','gt_zombie','gt_pink']
$$;
create or replace function public._daily_today() returns text[] language sql stable as $$
  select array_agg(p[1 + ((3 * k + i) % cardinality(p) + cardinality(p)) % cardinality(p)] order by i)
    from (select _daily_pool() as p, ((now() at time zone _game_tz())::date - date '2026-01-01') as k) x,
         generate_series(0, least(3, cardinality(_daily_pool())) - 1) as i
$$;

-- Christmas crate items (shop crates, until the pass ends). Order inside each list:
-- 3 common, 2 rare, 1 legendary (see open_crate()).
create or replace function public._xmas_crate_skins() returns text[] language sql immutable as $$
  select array['xs_candy','xs_ginger','xs_elf','xs_snowman','xs_reindeer','xs_nutcracker']
$$;
create or replace function public._xmas_crate_balls() returns text[] language sql immutable as $$
  select array['ball_snow','ball_ginger','ball_present','ball_ornament','ball_star','ball_lights']
$$;

-- Style collection (shop, replaces the neon skins): Lava, Ice, Galaxy, Camo, Gold Chrome, Zebra.
-- Skins 40 gold, balls 20, capes 30, or a full set (skin + ball + cape) for 80.
create or replace function public._style_skins() returns text[] language sql immutable as $$
  select array['sk_lava','sk_ice','sk_galaxy','sk_camo','sk_chrome','sk_zebra']
$$;
create or replace function public._style_balls() returns text[] language sql immutable as $$
  select array['ball_lava','ball_ice','ball_galaxy','ball_camo','ball_chrome','ball_zebra']
$$;
create or replace function public._style_capes() returns text[] language sql immutable as $$
  select array['cape_lava','cape_ice','cape_galaxy','cape_camo','cape_chrome','cape_zebra']
$$;

-- Food Fight (shop, replaces the Style collection): taco, donut, pizza, burger, hot dog, ice cream.
-- Skins 40 gold, balls 20, capes 30, or a full set (skin + ball + cape, 'pack_food_taco') for 80.
create or replace function public._food_skins() returns text[] language sql immutable as $$
  select array['ff_taco','ff_donut','ff_pizza','ff_burger','ff_hotdog','ff_icecream']
$$;
create or replace function public._food_balls() returns text[] language sql immutable as $$
  select array['ball_taco','ball_donut','ball_pizza','ball_burger','ball_hotdog','ball_icecream']
$$;
create or replace function public._food_capes() returns text[] language sql immutable as $$
  select array['cape_taco','cape_donut','cape_pizza','cape_burger','cape_hotdog','cape_icecream']
$$;

-- Super hero footballs (30 gold each, or 70 with the matching hero skin as a pack)
create or replace function public._hero_balls() returns text[] language sql immutable as $$
  select array['ball_web','ball_iron','ball_claw','ball_thunder','ball_merc','ball_brute','ball_shield']
$$;

-- ROBO BEASTS (shop, replaces Food Fight): robot shark, T-rex, gorilla, eagle, bull, wolf.
-- Skins 40 gold, balls 20, capes 30, or a full set (skin + ball + cape, 'pack_robo_shark') for 80.
create or replace function public._robo_skins() returns text[] language sql immutable as $$
  select array['rb_shark','rb_rex','rb_gorilla','rb_eagle','rb_bull','rb_wolf']
$$;
create or replace function public._robo_balls() returns text[] language sql immutable as $$
  select array['ball_shark','ball_rex','ball_gorilla','ball_eagle','ball_bull','ball_wolf']
$$;
create or replace function public._robo_capes() returns text[] language sql immutable as $$
  select array['cape_shark','cape_rex','cape_gorilla','cape_eagle','cape_bull','cape_wolf']
$$;

-- Badge-only items (earned with badges, never sold)
-- (also the HACKER skin, won by beating the Insane computer)
create or replace function public._badge_skins() returns text[] language sql immutable as $$
  select array['bg_legend', 'hk_hacker', 'qs_allstar', 'qs_mvp', 'qs_endzone', 'qs_marathon']
$$;
-- Quest-only items (quest crates and milestones, never sold). The 4 skins are also in _badge_skins().
create or replace function public._quest_items() returns text[] language sql immutable as $$
  select array['qs_allstar', 'qs_mvp', 'qs_endzone', 'qs_marathon', 'cape_allstar', 'cape_mvp', 'cape_champ', 'cape_hawk']
$$;
create or replace function public._badge_items() returns text[] language sql immutable as $$
  select array['em_robot', 'em_backflip', 'cape_hof', 'bg_legend']
$$;
-- Touchdown celebrations sold in the shop: 67 (30 gold), the Griddy (40 gold). Spike and Flex are free.
create or replace function public._emote_shop() returns text[] language sql immutable as $$
  select array['em_67', 'em_griddy', 'em_takel', 'em_reindeer']
$$;

alter table public.profiles drop constraint if exists profiles_jersey_color_check;
alter table public.profiles add constraint profiles_jersey_color_check check (
  jersey_color in ('red','orange','yellow','green','blue','indigo','violet','black','white','grinch','santa')
  or jersey_color = any (public._neon_skins()) or jersey_color = any (public._hero_skins())
  or jersey_color = any (public._buddy_skins()) or jersey_color = any (public._sunset_skins())
  or jersey_color = any (public._xmas_crate_skins()) or jersey_color = any (public._style_skins())
  or jersey_color = any (public._badge_skins()) or jersey_color = any (public._food_skins())
  or jersey_color = any (public._trooper_skins()) or jersey_color = any (public._bm_skins())
  or jersey_color = any (public._robo_skins()));
alter table public.profiles drop constraint if exists helmet_color_valid;
alter table public.profiles add constraint helmet_color_valid check (helmet_color is null
  or helmet_color in ('red','orange','yellow','green','blue','indigo','violet','black','white','gold','silver')
  or helmet_color = any (public._neon_skins()));

create table if not exists public.owned_items (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  item       text not null,
  bought_at  timestamptz not null default now(),
  primary key (user_id, item)
);
alter table public.owned_items enable row level security;
drop policy if exists "players see their items" on public.owned_items;
create policy "players see their items" on public.owned_items
  for select to authenticated using (auth.uid() = user_id);
revoke all on public.owned_items from anon, authenticated;
grant select on public.owned_items to authenticated;  -- buying only through buy_item()

-- How each skin was bought: 'single' (bought alone) or 'pack' (came with the Neon Pack)
alter table public.owned_items add column if not exists source text;
-- Older purchases: the pack adds all its skins at the same moment, single buys never share a moment
update public.owned_items o set source = case when exists (
    select 1 from public.owned_items x where x.user_id = o.user_id and x.item <> o.item and x.bought_at = o.bought_at)
  then 'pack' else 'single' end
 where o.source is null;

-- Christmas pass rewards worn in games (see the Christmas pass section at the end)
alter table public.profiles add column if not exists xmas_wins int not null default 0;     -- pass tiers reached (0-20)
alter table public.profiles add column if not exists sword_wins int not null default 0;    -- wins since getting the sword (0-6)
alter table public.profiles add column if not exists sword_level int not null default 0;   -- 0 wood .. 6 netherite
alter table public.profiles add column if not exists neon_ball text;                       -- the one neon ball color picked
alter table public.profiles add column if not exists ball_skin text;                       -- null = normal ball, 'neon', 'sword'
alter table public.profiles add column if not exists cape_on boolean not null default false;
alter table public.profiles add column if not exists cape_skin text;                       -- which cape (null = Christmas cape)
alter table public.profiles drop constraint if exists cape_skin_valid;
alter table public.profiles add constraint cape_skin_valid check (cape_skin is null or cape_skin in ('xmas','lava','ice','galaxy','camo','chrome','zebra','hof','taco','donut','pizza','burger','hotdog','icecream','allstar','mvp','champ','hawk','drake','ore','cave','shark','rex','gorilla','eagle','bull','wolf'));
-- Up to 4 celebration emotes picked for the touchdown wheel
alter table public.profiles add column if not exists emotes text[] not null default '{spike,flex}';
alter table public.profiles drop constraint if exists emotes_valid;
alter table public.profiles add constraint emotes_valid check (cardinality(emotes) <= 4
  and emotes <@ array['spike','flex','67','griddy','takel','reindeer','robot','backflip']::text[]);
alter table public.profiles drop constraint if exists ball_skin_valid;
alter table public.profiles add constraint ball_skin_valid check (ball_skin is null or ball_skin in ('neon','sword','web','iron','claw','thunder','merc','xmas','snow','ginger','present','ornament','star','lights','lava','ice','galaxy','camo','chrome','zebra','taco','donut','pizza','burger','hotdog','icecream','pickaxe','gem','dyn','magma','boat','brute','shield','shark','rex','gorilla','eagle','bull','wolf'));
alter table public.profiles drop constraint if exists neon_ball_valid;
alter table public.profiles add constraint neon_ball_valid check (neon_ball is null or neon_ball = any (public._neon_skins()));
alter table public.profiles drop constraint if exists sword_level_valid;
alter table public.profiles add constraint sword_level_valid check (sword_level between 0 and 6 and sword_wins between 0 and 6);
grant update (display_name, jersey_color, helmet_color, ball_skin, cape_on, cape_skin, emotes) on public.profiles to authenticated;
-- Block Mine event: pickaxe tier (0 wooden .. 5 diamond, bought with gems) and the armor (upgrades with wins like the sword)
alter table public.profiles add column if not exists pick_level int not null default 0;
alter table public.profiles add column if not exists armor_wins int not null default 0;
alter table public.profiles add column if not exists armor_level int not null default 0;  -- 0 wooden .. 6 dark steel
alter table public.profiles add column if not exists armor_on boolean not null default false;
alter table public.profiles drop constraint if exists bm_levels_valid;
alter table public.profiles add constraint bm_levels_valid check (pick_level between 0 and 5 and armor_wins between 0 and 6 and armor_level between 0 and 6);
grant update (armor_on) on public.profiles to authenticated;

-- You can only wear skins and items you own. The Grinch skin's colors can't be changed.
create or replace function public._check_skins() returns trigger language plpgsql security definer set search_path = public as $$
declare owns_it boolean;
begin
  if new.jersey_color is distinct from old.jersey_color
     and (new.jersey_color = any (_neon_skins()) or new.jersey_color = any (_hero_skins()) or new.jersey_color in ('grinch', 'santa')
          or new.jersey_color = any (_buddy_skins()) or new.jersey_color = any (_sunset_skins()) or new.jersey_color = any (_xmas_crate_skins()) or new.jersey_color = any (_style_skins())
          or new.jersey_color = any (_badge_skins()) or new.jersey_color = any (_food_skins()) or new.jersey_color = any (_trooper_skins())
          or new.jersey_color = any (_bm_skins()) or new.jersey_color = any (_robo_skins()))
     and not exists (select 1 from owned_items where user_id = new.id and item = new.jersey_color) then
    raise exception 'YOU DON''T OWN THAT SKIN';
  end if;
  if new.helmet_color is distinct from old.helmet_color and new.helmet_color = any (_neon_skins())
     and not exists (select 1 from owned_items where user_id = new.id and item = new.helmet_color) then
    raise exception 'YOU DON''T OWN THAT SKIN';
  end if;
  -- Grinch and hero costumes come with their own helmet/mask
  if new.jersey_color in ('grinch', 'santa') or new.jersey_color = any (_hero_skins()) or new.jersey_color = any (_xmas_crate_skins())
     or new.jersey_color = any (_style_skins()) or new.jersey_color = any (_buddy_skins()) or new.jersey_color = any (_sunset_skins())
     or new.jersey_color = any (_badge_skins()) or new.jersey_color = any (_food_skins()) or new.jersey_color = any (_trooper_skins())
     or new.jersey_color = any (_bm_skins()) or new.jersey_color = any (_robo_skins()) then
    new.helmet_color := null;   -- full costumes come with their own head
  end if;
  if new.ball_skin is distinct from old.ball_skin then
    if new.ball_skin = 'neon' and new.neon_ball is null then raise exception 'PICK YOUR NEON BALL COLOR FIRST'; end if;
    if new.ball_skin = 'sword' and not exists (select 1 from owned_items where user_id = new.id and item = 'ball_sword') then
      raise exception 'YOU DON''T OWN THAT BALL';
    end if;
    if ('ball_' || new.ball_skin) = any (_hero_balls() || array['ball_xmas'] || _xmas_crate_balls() || _style_balls() || _food_balls() || _bm_balls() || _robo_balls())
       and not exists (select 1 from owned_items where user_id = new.id and item = 'ball_' || new.ball_skin) then
      raise exception 'YOU DON''T OWN THAT BALL';
    end if;
  end if;
  -- Capes: wear one you own (cape_skin null = the Christmas cape)
  if new.cape_on and (not old.cape_on or new.cape_skin is distinct from old.cape_skin)
     and not exists (select 1 from owned_items where user_id = new.id and item = 'cape_' || coalesce(new.cape_skin, 'xmas')) then
    raise exception 'YOU DON''T OWN THAT CAPE';
  end if;
  -- Emotes: Spike and Flex are free, the rest must be owned
  if new.emotes is distinct from old.emotes and exists (
       select 1 from unnest(new.emotes) as e
        where e not in ('spike', 'flex')
          and not exists (select 1 from owned_items where user_id = new.id and item = 'em_' || e)) then
    raise exception 'YOU DON''T OWN THAT EMOTE';
  end if;
  -- Block Mine armor goes over any skin once you own it
  if new.armor_on and not old.armor_on and not exists (select 1 from owned_items where user_id = new.id and item = 'armor_wood') then
    raise exception 'YOU DON''T OWN ANY ARMOR';
  end if;
  return new;
end $$;
drop trigger if exists check_skins on public.profiles;
create trigger check_skins before update of jersey_color, helmet_color, ball_skin, cape_on, cape_skin, emotes, armor_on on public.profiles
  for each row execute function public._check_skins();

-- Buy one neon skin (20 gold), the whole pack ('pack_neon', 100 gold), a hero skin (50 gold),
-- a hero football ('ball_web' etc., 30 gold) or a hero pack ('pack_hero_web' etc.: skin + football,
-- always 70 gold). Returns your new gold.
create or replace function public.buy_item(item_id text)
returns int language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); price int; have int; left_gold int; missing int; hero text; hball text; sset text; rset text; bpack boolean := false;
begin
  if me is null then raise exception 'not signed in'; end if;
  if _is_banned(me) then raise exception 'BANNED PLAYERS CAN''T BUY'; end if;
  select gold into have from profiles where id = me for update;
  if item_id = 'pack_neon' or item_id = any (_neon_skins()) then
    raise exception 'NEON SKINS AREN''T SOLD ANYMORE';   -- players who bought them keep them
  elsif item_id = any (_style_skins() || _style_balls() || _style_capes())
     or (item_id like 'pack\_set\_%' and ('sk_' || substr(item_id, 10)) = any (_style_skins())) then
    raise exception 'THE STYLE COLLECTION ISN''T SOLD ANYMORE';   -- owners keep theirs
  elsif not _food_on_sale() and (item_id = any (_food_skins() || _food_balls() || _food_capes()) or item_id like 'pack\_food\_%') then
    raise exception 'FOOD FIGHT ISN''T SOLD ANYMORE';   -- owners keep theirs
  elsif item_id = any (_robo_skins()) then
    if exists (select 1 from owned_items where user_id = me and item = item_id) then raise exception 'YOU ALREADY OWN THAT SKIN'; end if;
    price := 40;
  elsif item_id = any (_robo_balls()) then
    if exists (select 1 from owned_items where user_id = me and item = item_id) then raise exception 'YOU ALREADY OWN THAT BALL'; end if;
    price := 20;
  elsif item_id = any (_robo_capes()) then
    if exists (select 1 from owned_items where user_id = me and item = item_id) then raise exception 'YOU ALREADY OWN THAT CAPE'; end if;
    price := 30;
  elsif item_id like 'pack\_robo\_%' and ('rb_' || substr(item_id, 11)) = any (_robo_skins()) then
    rset := substr(item_id, 11);               -- pack_robo_shark -> shark
    if (select count(*) from owned_items where user_id = me and item in ('rb_' || rset, 'ball_' || rset, 'cape_' || rset)) = 3 then
      raise exception 'YOU ALREADY OWN THAT WHOLE SET';
    end if;
    price := 80;                               -- always 80, even if you own part of it
  elsif item_id = any (_food_skins()) then
    if exists (select 1 from owned_items where user_id = me and item = item_id) then raise exception 'YOU ALREADY OWN THAT SKIN'; end if;
    price := 40;
  elsif item_id = any (_food_balls()) then
    if exists (select 1 from owned_items where user_id = me and item = item_id) then raise exception 'YOU ALREADY OWN THAT BALL'; end if;
    price := 20;
  elsif item_id = any (_food_capes()) then
    if exists (select 1 from owned_items where user_id = me and item = item_id) then raise exception 'YOU ALREADY OWN THAT CAPE'; end if;
    price := 30;
  elsif item_id like 'pack\_food\_%' and ('ff_' || substr(item_id, 11)) = any (_food_skins()) then
    sset := substr(item_id, 11);               -- pack_food_taco -> taco
    if (select count(*) from owned_items where user_id = me and item in ('ff_' || sset, 'ball_' || sset, 'cape_' || sset)) = 3 then
      raise exception 'YOU ALREADY OWN THAT WHOLE SET';
    end if;
    price := 80;                               -- always 80, even if you own part of it
  elsif item_id = any (_emote_shop()) then
    if exists (select 1 from owned_items where user_id = me and item = item_id) then raise exception 'YOU ALREADY OWN THAT EMOTE'; end if;
    price := case item_id when 'em_67' then 30 when 'em_takel' then 30 when 'em_reindeer' then 50 else 40 end;
  elsif item_id = any (_water_buddies()) then
    raise exception 'WATER BUDDIES AREN''T SOLD ANYMORE';   -- owners keep theirs
  elsif not _earth_buddies_on_sale() and (item_id = any (_earth_buddies()) or item_id = 'pack_buddy') then
    raise exception 'EARTH BUDDIES AREN''T SOLD ANYMORE';   -- owners keep theirs
  elsif item_id = any (_earth_buddies()) then
    if exists (select 1 from owned_items where user_id = me and item = item_id) then raise exception 'YOU ALREADY OWN THAT SKIN'; end if;
    price := 50;
  elsif item_id = any (_sunset_skins()) then
    if exists (select 1 from owned_items where user_id = me and item = item_id) then raise exception 'YOU ALREADY OWN THAT SKIN'; end if;
    price := 50;
  elsif item_id = any (_trooper_skins()) then
    if exists (select 1 from owned_items where user_id = me and item = item_id) then raise exception 'YOU ALREADY OWN THAT SKIN'; end if;
    if not (item_id = any (_daily_today())) then raise exception 'THAT SKIN ISN''T IN TODAY''S SHOP. CHECK BACK TOMORROW'; end if;
    price := 50;
  elsif item_id = 'pack_trooper' then
    raise exception 'THE AIRBORNE PACK ISN''T SOLD ANYMORE';   -- the skins are daily skins now
  elsif item_id = 'pack_buddy' then
    -- All 7 Buddies for 280; if you already have some, you only pay 50 for each one you're missing (max 280)
    select cardinality(_earth_buddies()) - count(*) into missing from owned_items where user_id = me and item = any (_earth_buddies());
    if missing = 0 then raise exception 'YOU ALREADY OWN EVERY EARTH BUDDY'; end if;
    price := least(280, missing * 50);
    bpack := true;
  elsif not _heroes_on_sale() and (item_id = any (_hero_skins()) or item_id = any (_hero_balls()) or item_id like 'pack\_hero\_%') then
    raise exception 'SUPER HEROES AREN''T SOLD RIGHT NOW';   -- owners keep theirs
  elsif item_id = any (_hero_skins()) then
    if exists (select 1 from owned_items where user_id = me and item = item_id) then raise exception 'YOU ALREADY OWN THAT SKIN'; end if;
    price := 50;
  elsif item_id = any (_hero_balls()) then
    if exists (select 1 from owned_items where user_id = me and item = item_id) then raise exception 'YOU ALREADY OWN THAT BALL'; end if;
    price := 30;
  elsif item_id like 'pack\_hero\_%' and substr(item_id, 6) = any (_hero_skins()) then
    hero := substr(item_id, 6);                -- pack_hero_web -> hero_web
    hball := 'ball_' || substr(item_id, 11);   -- pack_hero_web -> ball_web
    if (select count(*) from owned_items where user_id = me and item in (hero, hball)) = 2 then
      raise exception 'YOU ALREADY OWN THAT WHOLE PACK';
    end if;
    price := 70;
  else
    raise exception 'THAT ITEM ISN''T FOR SALE';
  end if;
  if have < price then raise exception 'NOT ENOUGH GOLD: YOU NEED % MORE', price - have; end if;
  update profiles set gold = gold - price where id = me returning gold into left_gold;
  if rset is not null then
    insert into owned_items (user_id, item, source)
      values (me, 'rb_' || rset, 'pack'), (me, 'ball_' || rset, 'pack'), (me, 'cape_' || rset, 'pack') on conflict do nothing;
  elsif sset is not null then
    insert into owned_items (user_id, item, source)
      values (me, 'ff_' || sset, 'pack'), (me, 'ball_' || sset, 'pack'), (me, 'cape_' || sset, 'pack') on conflict do nothing;
  elsif hero is not null then
    insert into owned_items (user_id, item, source) values (me, hero, 'pack'), (me, hball, 'pack') on conflict do nothing;
  elsif bpack then
    insert into owned_items (user_id, item, source)
      select me, b, 'buddy_pack' from unnest(_earth_buddies()) as b on conflict do nothing;
  else
    insert into owned_items (user_id, item, source) values (me, item_id, 'single');
  end if;
  return left_gold;
end $$;
revoke execute on function public.buy_item(text) from public, anon;
grant execute on function public.buy_item(text) to authenticated;

-- Admin only: how many players bought each item. 'pack_neon' row = players who bought the pack;
-- each skin row = everyone who owns it (alone = bought by itself, via_pack = came with the pack).
create or replace function public.shop_stats()
returns table (skin text, owners int, alone int, via_pack int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'not allowed'; end if;
  return query
    select 'pack_neon'::text,
           (select count(distinct o.user_id) from owned_items o where o.source = 'pack')::int, 0,
           (select count(distinct o.user_id) from owned_items o where o.source = 'pack')::int
    union all
    select n.s,
           (select count(*) from owned_items o where o.item = n.s)::int,
           (select count(*) from owned_items o where o.item = n.s and o.source = 'single')::int,
           (select count(*) from owned_items o where o.item = n.s and o.source = 'pack')::int
      from unnest(_neon_skins()) with ordinality as n(s, i)
    union all
    select h.s,
           (select count(*) from owned_items o where o.item = h.s)::int,
           (select count(*) from owned_items o where o.item = h.s and o.source = 'single')::int,
           (select count(*) from owned_items o where o.item = h.s and o.source = 'pack')::int
      from unnest(_hero_skins() || _hero_balls()) as h(s)
    union all
    -- hero packs: everyone who got that hero's football from the pack
    select 'pack_' || h.s,
           (select count(*) from owned_items o where o.item = 'ball_' || substr(h.s, 6) and o.source = 'pack')::int, 0,
           (select count(*) from owned_items o where o.item = 'ball_' || substr(h.s, 6) and o.source = 'pack')::int
      from unnest(_hero_skins()) as h(s)
    union all
    select b.s,
           (select count(*) from owned_items o where o.item = b.s)::int,
           (select count(*) from owned_items o where o.item = b.s and o.source = 'single')::int,
           (select count(*) from owned_items o where o.item = b.s and o.source = 'buddy_pack')::int
      from unnest(_buddy_skins() || _sunset_skins()) as b(s)
    union all
    select t.s,
           (select count(*) from owned_items o where o.item = t.s)::int,
           (select count(*) from owned_items o where o.item = t.s and o.source = 'single')::int,
           (select count(*) from owned_items o where o.item = t.s and o.source = 'trooper_pack')::int
      from unnest(_trooper_skins()) as t(s)
    union all
    select 'pack_buddy'::text,
           (select count(distinct o.user_id) from owned_items o where o.source = 'buddy_pack')::int, 0,
           (select count(distinct o.user_id) from owned_items o where o.source = 'buddy_pack')::int;
end $$;
revoke execute on function public.shop_stats() from public, anon;
grant execute on function public.shop_stats() to authenticated;

-- ============================================================
-- Christmas pass: 20 tiers, 1 rewarded online win = 1 tier. Ends Jan 10 (midnight, game clock).
--   tiers 1-4: 10 gold    tier 5: neon ball (pick one color, once)
--   tiers 6-9: 15 gold    tier 10: Christmas cape
--   tiers 11-14: 20 gold  tier 15: wooden sword ball (upgrade it in the inventory)
--   tiers 16-19: 25 gold  tier 20: Grinch skin (only from the pass)
-- Every win after getting the sword unlocks one sword upgrade:
--   wood -> stone -> copper -> iron -> gold -> diamond -> netherite (keeps working after the pass ends)
-- ============================================================
create or replace function public._xmas_pass_end() returns timestamptz language sql immutable as $$
  select '2027-01-11 06:00:00+00'::timestamptz
$$;
create or replace function public._xmas_item(tier int) returns text language sql immutable as $$
  select case tier when 5 then 'ball_neon' when 10 then 'cape_xmas' when 15 then 'ball_sword' when 20 then 'grinch' end
$$;
create or replace function public._xmas_gold(tier int) returns int language sql immutable as $$
  select case when tier % 5 = 0 then 0 when tier < 5 then 10 when tier < 10 then 15 when tier < 15 then 20 else 25 end
$$;

-- One step of the pass, exactly like a win: a sword upgrade step (if they already have the sword),
-- then the next tier and its reward. Returns the new tier, or null if the pass was already finished.
create or replace function public._xmas_step(uid uuid, pass_open boolean) returns int
language plpgsql security definer set search_path = public as $$
declare t int;
begin
  -- the win that gives the sword doesn't count as an upgrade: only wins after it
  update profiles set sword_wins = sword_wins + 1
   where id = uid and sword_wins < 6
     and exists (select 1 from owned_items where user_id = uid and item = 'ball_sword');
  -- Block Mine armor: every win after buying it unlocks the next armor upgrade
  update profiles set armor_wins = armor_wins + 1
   where id = uid and armor_wins < 6
     and exists (select 1 from owned_items where user_id = uid and item = 'armor_wood');
  if not pass_open then return null; end if;
  update profiles set xmas_wins = xmas_wins + 1 where id = uid and xmas_wins < 20 returning xmas_wins into t;
  if t is null then return null; end if;
  if _xmas_item(t) is null then
    update profiles set gold = gold + _xmas_gold(t) where id = uid;
  else
    insert into owned_items (user_id, item, source) values (uid, _xmas_item(t), 'pass') on conflict do nothing;
  end if;
  return t;
end $$;
revoke execute on function public._xmas_step(uuid, boolean) from public, anon, authenticated;

-- Called by _settle() for every win that gives rewards
create or replace function public._xmas_win(uid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _xmas_step(uid, now() < _xmas_pass_end());
end $$;
revoke execute on function public._xmas_win(uuid) from public, anon, authenticated;

-- Admin only: skip a player's pass forward. whole = false: +1 tier; true: straight to tier 20.
-- Each skipped tier counts like a win: its gold or item, plus a sword upgrade step once they have the sword.
-- Returns the player's new tier.
create or replace function public.admin_skip_pass(uid uuid, whole boolean default false) returns int
language plpgsql security definer set search_path = public as $$
declare t int;
begin
  if not _is_admin() then raise exception 'not allowed'; end if;
  select xmas_wins into t from profiles where id = uid for update;
  if t is null then raise exception 'PLAYER NOT FOUND'; end if;
  if t >= 20 then raise exception 'THEY ALREADY FINISHED THE PASS'; end if;
  loop
    t := _xmas_step(uid, true);
    exit when not whole or t >= 20;
  end loop;
  return t;
end $$;
revoke execute on function public.admin_skip_pass(uuid, boolean) from public, anon;
grant execute on function public.admin_skip_pass(uuid, boolean) to authenticated;
revoke execute on function public._xmas_pass_end() from anon;
revoke execute on function public._xmas_item(int) from anon;
revoke execute on function public._xmas_gold(int) from anon;

-- Tier 5 reward: pick your neon ball color. Only once per account.
create or replace function public.choose_neon_ball(color text) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not signed in'; end if;
  if not exists (select 1 from owned_items where user_id = me and item = 'ball_neon') then
    raise exception 'REACH TIER 5 OF THE CHRISTMAS PASS FIRST';
  end if;
  if not (color = any (_neon_skins())) then raise exception 'PICK ONE OF THE NEON COLORS'; end if;
  update profiles set neon_ball = color, ball_skin = 'neon' where id = me and neon_ball is null;
  if not found then raise exception 'YOU ALREADY PICKED YOUR NEON BALL'; end if;
end $$;
revoke execute on function public.choose_neon_ball(text) from public, anon;
grant execute on function public.choose_neon_ball(text) to authenticated;

-- Use one unlocked sword upgrade. Returns the new level (0 wood .. 6 netherite).
create or replace function public.upgrade_sword() returns int
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); lvl int;
begin
  if me is null then raise exception 'not signed in'; end if;
  update profiles set sword_level = sword_level + 1
   where id = me and sword_level < least(sword_wins, 6)
     and exists (select 1 from owned_items where user_id = me and item = 'ball_sword')
   returning sword_level into lvl;
  if lvl is null then raise exception 'WIN AN ONLINE GAME TO UNLOCK THE NEXT UPGRADE'; end if;
  return lvl;
end $$;
revoke execute on function public.upgrade_sword() from public, anon;
grant execute on function public.upgrade_sword() to authenticated;

-- Admin only: set a player's pass tier (0-20). Gives the item rewards up to that tier (not the gold).
create or replace function public.admin_set_pass(uid uuid, tier int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'not allowed'; end if;
  if tier is null or tier < 0 or tier > 20 then raise exception 'TIER MUST BE 0 TO 20'; end if;
  update profiles set xmas_wins = tier where id = uid;
  insert into owned_items (user_id, item, source)
    select uid, _xmas_item(t), 'pass' from generate_series(5, tier, 5) t on conflict do nothing;
end $$;
revoke execute on function public.admin_set_pass(uuid, int) from public, anon;
grant execute on function public.admin_set_pass(uuid, int) to authenticated;

-- ---------- Admin: watch live games ----------
-- Online games that are still being played (both players sent a heartbeat in the last 30 s).
-- The admin then joins the game's realtime channel and watches the host's updates.
drop function if exists public.admin_live_matches();
create or replace function public.admin_live_matches()
returns table (id uuid, kind text, mode text, p1_name text, p2_name text, p1_score int, p2_score int, started timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'not allowed'; end if;
  return query
    select m.id, m.kind, m.mode, a.display_name, b.display_name, m.p1_score, m.p2_score, m.created_at
      from matches m
      join profiles a on a.id = m.p1
      join profiles b on b.id = m.p2
     where m.status = 'active'
       and m.p1_seen > now() - interval '30 seconds'
       and m.p2_seen > now() - interval '30 seconds'
     order by m.created_at desc;
end $$;
revoke execute on function public.admin_live_matches() from public, anon;
grant execute on function public.admin_live_matches() to authenticated;

-- ---------- Leaderboard skins ----------
-- #1 wears a crown, #2 can wear an all-silver skin, #3 all-bronze. Only while they hold that
-- spot: the game works that out from the live leaderboard, so only the on/off choices are stored.
alter table public.profiles add column if not exists crown_on boolean not null default true;    -- #1: show the crown
alter table public.profiles add column if not exists medal_skin boolean not null default false; -- #2/#3: wear silver/bronze
grant update (crown_on, medal_skin) on public.profiles to authenticated;
-- ---------- Games vs the computer (difficulty rewards) ----------
-- EASY: practice, nothing is saved. MEDIUM: a win gives 5 gold + one Christmas pass win (no rank).
-- HARD: exactly like an online game vs a player of your own rank: win = rank + 10 gold + pass win,
-- loss (or quitting) = rank drops. The game runs on the player's computer, so the database only
-- pays for games that lasted at least 4 minutes (a quit still counts as a hard loss).
create table if not exists public.ai_games (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles(id) on delete cascade,
  level        text not null check (level in ('medium','hard')),
  status       text not null default 'active' check (status in ('active','finished')),
  my_score     int,
  ai_score     int,
  result       text,               -- win / loss / tie / short / quit
  rank_change  int not null default 0,
  gold         int not null default 0,
  created_at   timestamptz not null default now(),
  finished_at  timestamptz
);
alter table public.ai_games add column if not exists mode text not null default 'full';
alter table public.ai_games drop constraint if exists ai_games_mode_valid;
alter table public.ai_games add constraint ai_games_mode_valid check (mode in ('full','ot','chaos'));
alter table public.ai_games drop constraint if exists ai_games_level_check;
alter table public.ai_games add constraint ai_games_level_check check (level in ('medium','hard','insane','dynasty'));
alter table public.ai_games add column if not exists stage text;   -- dynasty games: 'reg', 'semi' or 'final'
alter table public.ai_games enable row level security;
revoke all on public.ai_games from anon, authenticated;  -- only the functions below touch it

-- ---------- Dynasty mode ----------
-- Your franchise (roster, draft, facilities...) is saved in the browser. The database keeps the season
-- record so rewards can't be faked: 12 regular-season games, 7 wins makes the playoffs, then a semifinal
-- and the championship. Wins: regular season +5 gold +1 rank, playoffs +10 gold +2 rank, title +50 gold +5 rank.
create table if not exists public.dynasty (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  season      int not null default 1,
  games       int not null default 0,       -- regular-season games played
  wins        int not null default 0,
  losses      int not null default 0,
  po          int not null default 0,       -- playoff games won this season (2 = champions)
  eliminated  boolean not null default false,
  champs      int not null default 0,       -- championships, all time
  updated_at  timestamptz not null default now()
);
alter table public.dynasty enable row level security;
drop policy if exists "dynasty: read own" on public.dynasty;
create policy "dynasty: read own" on public.dynasty for select using (auth.uid() = user_id);
revoke insert, update, delete on public.dynasty from anon, authenticated;
grant select on public.dynasty to authenticated;

create or replace function public._dynasty_row() returns dynasty
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); d dynasty;
begin
  if me is null then raise exception 'not allowed'; end if;
  insert into dynasty (user_id) values (me) on conflict do nothing;
  select * into d from dynasty where user_id = me for update;
  return d;
end $$;
revoke execute on function public._dynasty_row() from public, anon, authenticated;

create or replace function public.dynasty_state() returns json
language plpgsql security definer set search_path = public as $$
declare d dynasty := _dynasty_row();
begin return row_to_json(d); end $$;

-- Start your next Dynasty game. Returns {gid, stage}.
create or replace function public.dynasty_start() returns json
language plpgsql security definer set search_path = public as $$
declare d dynasty := _dynasty_row(); old uuid; gid uuid; st text;
begin
  for old in select id from ai_games where user_id = d.user_id and status = 'active' loop
    perform _ai_finish(old, 0, 0, true);
  end loop;
  select * into d from dynasty where user_id = d.user_id;
  if d.games < 12 then st := 'reg';
  elsif d.wins >= 7 and not d.eliminated and d.po < 2 then st := case when d.po = 0 then 'semi' else 'final' end;
  else raise exception 'THE SEASON IS OVER: START THE NEXT SEASON';
  end if;
  insert into ai_games (user_id, level, mode, stage) values (d.user_id, 'dynasty', 'full', st) returning id into gid;
  return json_build_object('gid', gid, 'stage', st);
end $$;

-- Next season (only once this one is over)
create or replace function public.dynasty_next_season() returns json
language plpgsql security definer set search_path = public as $$
declare d dynasty := _dynasty_row();
begin
  if d.games < 12 or (d.wins >= 7 and not d.eliminated and d.po < 2) then raise exception 'THE SEASON ISN''T OVER YET'; end if;
  update dynasty set season = season + 1, games = 0, wins = 0, losses = 0, po = 0, eliminated = false, updated_at = now()
   where user_id = d.user_id returning * into d;
  return row_to_json(d);
end $$;

-- New franchise: back to season 1 (championships stay)
create or replace function public.dynasty_reset() returns json
language plpgsql security definer set search_path = public as $$
declare d dynasty := _dynasty_row();
begin
  update ai_games set status = 'finished', result = 'quit', finished_at = now() where user_id = d.user_id and level = 'dynasty' and status = 'active';
  update dynasty set season = 1, games = 0, wins = 0, losses = 0, po = 0, eliminated = false, updated_at = now()
   where user_id = d.user_id returning * into d;
  return row_to_json(d);
end $$;
revoke execute on function public.dynasty_state() from public, anon;
revoke execute on function public.dynasty_start() from public, anon;
revoke execute on function public.dynasty_next_season() from public, anon;
revoke execute on function public.dynasty_reset() from public, anon;
grant execute on function public.dynasty_state() to authenticated;
grant execute on function public.dynasty_start() to authenticated;
grant execute on function public.dynasty_next_season() to authenticated;
grant execute on function public.dynasty_reset() to authenticated;

create or replace function public._ai_finish(gid uuid, mine int, theirs int, quit boolean)
returns json language plpgsql security definer set search_path = public as $$
declare g ai_games; r int; amt int := 0; gold_won int := 0; res text; tier int; margin int; mult int := _boost();
        item_won text; dy dynasty;
begin
  select * into g from ai_games where id = gid for update;
  if g.id is null or g.user_id <> auth.uid() then raise exception 'not allowed'; end if;
  if g.status = 'active' then
    mine := greatest(0, least(coalesce(mine, 0), 300));
    theirs := greatest(0, least(coalesce(theirs, 0), 300));
    if quit then res := 'quit';
    elsif now() - g.created_at < (case when g.mode = 'ot' then interval '1 minute' else interval '4 minutes' end) then res := 'short';
    elsif mine > theirs then res := 'win';
    elsif mine < theirs then res := 'loss';
    else res := 'tie';
    end if;
    select rank into r from profiles where id = g.user_id for update;
    if res = 'win' and g.level = 'medium' then
      gold_won := 5 * mult;
      update profiles set gold = gold + gold_won where id = g.user_id;
      tier := _xmas_step(g.user_id, now() < _xmas_pass_end());
    elsif res = 'win' and g.level = 'hard' then
      -- same as beating an online player with your own rank (see _settle)
      margin := mine - theirs;
      amt := greatest(1, round(r * least(0.10 + 0.05 * floor(margin / 7.0), 0.40)))::int * mult;
      gold_won := 10 * mult;
      update profiles set rank = rank + amt, wins = wins + 1, gold = gold + gold_won where id = g.user_id;
      tier := _xmas_step(g.user_id, now() < _xmas_pass_end());
    elsif res = 'win' and g.level = 'insane' then
      -- beat the Insane computer: the HACKER skin (10 gold if you already have it)
      insert into owned_items (user_id, item, source) values (g.user_id, 'hk_hacker', 'insane') on conflict do nothing;
      if found then item_won := 'hk_hacker'; else gold_won := 10; update profiles set gold = gold + 10 where id = g.user_id; end if;
    elsif g.level = 'dynasty' then
      -- Dynasty: the season record moves on (leaving or a short game counts as a loss, but costs nothing)
      select * into dy from dynasty where user_id = g.user_id for update;
      if dy.user_id is not null then
        if g.stage = 'reg' then
          if res = 'win' then gold_won := 5 * mult; amt := 1 * mult; end if;
          update dynasty set games = games + 1, wins = wins + (res = 'win')::int,
                 losses = losses + (res in ('loss', 'quit', 'short'))::int, updated_at = now() where user_id = g.user_id;
        elsif res = 'win' then
          if g.stage = 'final' then gold_won := 50 * mult; amt := 5 * mult; else gold_won := 10 * mult; amt := 2 * mult; end if;
          update dynasty set po = po + 1, champs = champs + (g.stage = 'final')::int, updated_at = now() where user_id = g.user_id;
        else
          update dynasty set eliminated = true, updated_at = now() where user_id = g.user_id;
        end if;
        if res = 'win' then
          update profiles set rank = rank + amt, gold = gold + gold_won where id = g.user_id;
          tier := _xmas_step(g.user_id, now() < _xmas_pass_end());
        end if;
      end if;
    elsif g.level = 'hard' and res in ('loss', 'quit') then
      margin := case when res = 'quit' then 0 else theirs - mine end;
      amt := least(greatest(1, round(r * least(0.10 + 0.05 * floor(greatest(margin, 0) / 7.0), 0.40)))::int * mult, greatest(r - 1, 0));
      update profiles set rank = rank - amt, losses = losses + 1 where id = g.user_id;
      res := 'loss';
    end if;
    update ai_games set status = 'finished', my_score = mine, ai_score = theirs, result = res,
      rank_change = amt, gold = gold_won, finished_at = now() where id = gid;
  else
    res := g.result; amt := g.rank_change; gold_won := g.gold;
  end if;
  return json_build_object('result', res, 'level', g.level, 'rank_change', amt, 'gold', gold_won, 'boost', mult,
    'tier', tier, 'rank', (select rank from profiles where id = g.user_id), 'item', item_won, 'stage', g.stage,
    'dynasty', (select row_to_json(d) from dynasty d where d.user_id = g.user_id));
end $$;
revoke execute on function public._ai_finish(uuid, int, int, boolean) from public, anon, authenticated;

-- Start a medium/hard game ('full' game, 'ot' = OT Showdown or 'chaos' = Weather Chaos). Any hard game you walked out of
-- before counts as a loss now.
drop function if exists public.start_ai_game(text);
create or replace function public.start_ai_game(level text, mode text default 'full') returns uuid
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); old uuid; gid uuid;
begin
  if me is null then raise exception 'not allowed'; end if;
  if level not in ('medium', 'hard', 'insane') then raise exception 'BAD LEVEL'; end if;
  if mode is null or mode not in ('full', 'ot', 'chaos') then raise exception 'BAD MODE'; end if;
  if level = 'insane' and mode <> 'full' then raise exception 'INSANE IS ONLY IN NORMAL GAMES'; end if;
  if level = 'hard' and _is_banned(me) then raise exception 'YOU ARE BANNED FROM RANKED GAMES'; end if;
  for old in select id from ai_games where user_id = me and status = 'active' loop
    perform _ai_finish(old, 0, 0, true);
  end loop;
  insert into ai_games (user_id, level, mode) values (me, level, mode) returning id into gid;
  return gid;
end $$;
-- Game over: rewards (if it lasted long enough)
create or replace function public.finish_ai_game(gid uuid, mine int, theirs int) returns json
language plpgsql security definer set search_path = public as $$
begin return _ai_finish(gid, mine, theirs, false); end $$;
-- Quit / closed the tab: a hard game counts as a loss, a medium game gives nothing
create or replace function public.concede_ai_game(gid uuid) returns json
language plpgsql security definer set search_path = public as $$
begin return _ai_finish(gid, 0, 0, true); end $$;
revoke execute on function public.start_ai_game(text, text) from public, anon;
revoke execute on function public.finish_ai_game(uuid, int, int) from public, anon;
revoke execute on function public.concede_ai_game(uuid) from public, anon;
grant execute on function public.start_ai_game(text, text) to authenticated;
grant execute on function public.finish_ai_game(uuid, int, int) to authenticated;
grant execute on function public.concede_ai_game(uuid) to authenticated;


-- ============================================================
-- Christmas presents: every player gets 3 presents to open on Christmas Eve, Christmas Day
-- and the day after (game clock). Present 1: 1 in 50 for the exclusive SANTA skin.
-- Present 2: 1 in 5 for 100 gold. Present 3: 1 in 10 for the candy-cane CHRISTMAS BALL.
-- A present that misses (or holds something you already own) gives 10 gold.
create or replace function public._presents_open(t timestamptz default now()) returns boolean language sql stable as $$
  select extract(month from t at time zone _game_tz()) = 12
     and extract(day from t at time zone _game_tz()) in (24, 25, 26)
$$;
revoke execute on function public._presents_open(timestamptz) from public, anon, authenticated;

create table if not exists public.xmas_presents (
  user_id   uuid not null references public.profiles(id) on delete cascade,
  yr        int not null,                                   -- a new set of presents every Christmas
  slot      int not null check (slot between 1 and 3),
  prize     text not null,                                  -- 'santa', 'gold100', 'ball_xmas' or 'gold10'
  gold      int not null default 0,
  opened_at timestamptz not null default now(),
  primary key (user_id, yr, slot)
);
alter table public.xmas_presents enable row level security;
drop policy if exists "players see their presents" on public.xmas_presents;
create policy "players see their presents" on public.xmas_presents
  for select to authenticated using (auth.uid() = user_id);
revoke all on public.xmas_presents from anon, authenticated;
grant select on public.xmas_presents to authenticated;  -- opening only through open_present()

create or replace function public.open_present(which int) returns json
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); y int; prize text; g int := 0; roll double precision := random();
begin
  if me is null then raise exception 'not signed in'; end if;
  if which is null or which not between 1 and 3 then raise exception 'BAD PRESENT'; end if;
  if not _presents_open() then
    raise exception 'PRESENTS CAN ONLY BE OPENED ON CHRISTMAS EVE, CHRISTMAS DAY AND THE DAY AFTER';
  end if;
  y := extract(year from now() at time zone _game_tz());
  perform 1 from profiles where id = me for update;
  if exists (select 1 from xmas_presents p where p.user_id = me and p.yr = y and p.slot = which) then
    raise exception 'YOU ALREADY OPENED THAT PRESENT';
  end if;
  if which = 1 and roll < 1.0 / 50 then prize := 'santa';
  elsif which = 2 and roll < 1.0 / 5 then prize := 'gold100'; g := 100;
  elsif which = 3 and roll < 1.0 / 10 then prize := 'ball_xmas';
  else prize := 'gold10'; g := 10;
  end if;
  if prize in ('santa', 'ball_xmas') and exists (select 1 from owned_items where user_id = me and item = prize) then
    prize := 'gold10'; g := 10;   -- already have it
  end if;
  if prize in ('santa', 'ball_xmas') then
    insert into owned_items (user_id, item, source) values (me, prize, 'present');
  end if;
  if g > 0 then update profiles set gold = gold + g where id = me; end if;
  insert into xmas_presents (user_id, yr, slot, prize, gold) values (me, y, which, prize, g);
  return json_build_object('slot', which, 'prize', prize, 'gold', g, 'total', (select gold from profiles where id = me));
end $$;
revoke execute on function public.open_present(int) from public, anon;
grant execute on function public.open_present(int) to authenticated;

-- ============================================================
-- Admin: give any item in the game to any player (yourself included), even exclusive ones
create or replace function public._all_items() returns text[] language sql immutable as $$
  select _neon_skins() || _hero_skins() || _hero_balls() || _buddy_skins() || _sunset_skins()
      || array['grinch', 'santa', 'cape_xmas', 'ball_sword', 'ball_neon', 'ball_xmas']
      || _xmas_crate_skins() || _xmas_crate_balls()
      || _style_skins() || _style_balls() || _style_capes()
      || _emote_shop() || _badge_items() || array['hk_hacker'] || _quest_items()
      || _food_skins() || _food_balls() || _food_capes() || _trooper_skins()
      || _bm_skins() || _bm_balls() || _bm_capes() || array['armor_wood']
      || _robo_skins() || _robo_balls() || _robo_capes()
$$;
create or replace function public.admin_give_item(uid uuid, item_id text) returns boolean
language plpgsql security definer set search_path = public as $$
declare added int;
begin
  if not _is_admin() then raise exception 'not allowed'; end if;
  if item_id is null or not (item_id = any (_all_items())) then raise exception 'NO SUCH ITEM'; end if;
  if not exists (select 1 from profiles where id = uid) then raise exception 'NO SUCH PLAYER'; end if;
  insert into owned_items (user_id, item, source) values (uid, item_id, 'admin') on conflict do nothing;
  get diagnostics added = row_count;
  return added > 0;   -- false = they already had it
end $$;
revoke execute on function public._all_items() from anon;
revoke execute on function public.admin_give_item(uuid, text) from public, anon;
grant execute on function public.admin_give_item(uuid, text) to authenticated;


-- ============================================================
-- Christmas crates (shop, until the Christmas pass ends): CHRISTMAS SKIN CRATE (40 gold) and
-- CHRISTMAS BALL CRATE (25 gold). Each opens one random item: common 60% (3 items),
-- rare 30% (2 items), legendary 10% (1 item). Getting one you already own gives back half the price.
create table if not exists public.crate_opens (
  id        bigserial primary key,
  user_id   uuid not null references public.profiles(id) on delete cascade,
  crate     text not null check (crate in ('skin', 'ball')),
  item      text not null,
  rarity    text not null,
  refund    int not null default 0,
  opened_at timestamptz not null default now()
);
alter table public.crate_opens enable row level security;
drop policy if exists "players see their crates" on public.crate_opens;
create policy "players see their crates" on public.crate_opens
  for select to authenticated using (auth.uid() = user_id);
revoke all on public.crate_opens from anon, authenticated;
grant select on public.crate_opens to authenticated;

create or replace function public.open_crate(crate text) returns json
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); price int; have int; items text[]; roll double precision := random();
        rarity text; pick text; refund int := 0; left_gold int;
begin
  if me is null then raise exception 'not signed in'; end if;
  if _is_banned(me) then raise exception 'BANNED PLAYERS CAN''T BUY'; end if;
  if now() >= _xmas_pass_end() then raise exception 'THE CHRISTMAS CRATES ARE GONE UNTIL NEXT YEAR'; end if;
  if crate = 'skin' then price := 40; items := _xmas_crate_skins();
  elsif crate = 'ball' then price := 25; items := _xmas_crate_balls();
  else raise exception 'NO SUCH CRATE'; end if;
  select gold into have from profiles where id = me for update;
  if have < price then raise exception 'NOT ENOUGH GOLD: YOU NEED % MORE', price - have; end if;
  if roll < 0.6 then rarity := 'common'; pick := items[1 + floor(random() * 3)::int];
  elsif roll < 0.9 then rarity := 'rare'; pick := items[4 + floor(random() * 2)::int];
  else rarity := 'legendary'; pick := items[6];
  end if;
  if exists (select 1 from owned_items where user_id = me and item = pick) then
    refund := round(price / 2.0);   -- duplicate: half the price back
  else
    insert into owned_items (user_id, item, source) values (me, pick, 'crate');
  end if;
  update profiles set gold = gold - price + refund where id = me returning gold into left_gold;
  insert into crate_opens (user_id, crate, item, rarity, refund) values (me, crate, pick, rarity, refund);
  return json_build_object('item', pick, 'rarity', rarity, 'refund', refund, 'gold', left_gold, 'duplicate', refund > 0);
end $$;
revoke execute on function public.open_crate(text) from public, anon;
grant execute on function public.open_crate(text) to authenticated;

-- ---------- Voting (menu VOTING button + a popup when there's a vote you haven't answered) ----------
-- Players vote YES or NO (and can change it). Only the admin sees the totals (admin_poll_results()).
-- Add a new vote by inserting a row into polls; set active = false to close one.
create table if not exists public.polls (
  id         text primary key,
  title      text not null,
  details    text,
  sort       int not null default 0,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.polls enable row level security;
drop policy if exists "players read polls" on public.polls;
create policy "players read polls" on public.polls for select to authenticated using (true);
revoke all on public.polls from anon, authenticated;
grant select on public.polls to authenticated;
insert into public.polls (id, title, details, sort) values
  ('gta_skins', 'GTA SKINS', 'SHOULD WE ADD GTA SKINS TO THE SHOP?', 1)
on conflict (id) do nothing;
-- The GTA skins vote is over (the admin still sees its results)
update public.polls set active = false where id = 'gta_skins';

create table if not exists public.poll_votes (
  poll_id    text not null references public.polls(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  vote       boolean not null,  -- true = YES
  created_at timestamptz not null default now(),
  primary key (poll_id, user_id)
);
alter table public.poll_votes enable row level security;
drop policy if exists "players read their votes" on public.poll_votes;
create policy "players read their votes" on public.poll_votes for select to authenticated using (user_id = auth.uid());
revoke all on public.poll_votes from anon, authenticated;
grant select on public.poll_votes to authenticated;

create or replace function public.cast_vote(pid text, yes boolean)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not signed in'; end if;
  if yes is null then raise exception 'PICK YES OR NO'; end if;
  if _is_banned(me) then raise exception 'BANNED PLAYERS CAN''T VOTE'; end if;
  if not exists (select 1 from polls where id = pid and active) then raise exception 'THAT VOTE IS CLOSED'; end if;
  insert into poll_votes (poll_id, user_id, vote) values (pid, me, yes)
  on conflict (poll_id, user_id) do update set vote = excluded.vote, created_at = now();
end $$;
revoke execute on function public.cast_vote(text, boolean) from public, anon;
grant execute on function public.cast_vote(text, boolean) to authenticated;

create or replace function public.admin_poll_results()
returns table (id text, title text, active boolean, yes int, no int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'not allowed'; end if;
  return query
    select p.id, p.title, p.active,
           (select count(*)::int from poll_votes v where v.poll_id = p.id and v.vote),
           (select count(*)::int from poll_votes v where v.poll_id = p.id and not v.vote)
      from polls p order by p.sort, p.created_at;
end $$;
revoke execute on function public.admin_poll_results() from public, anon;
grant execute on function public.admin_poll_results() to authenticated;

-- ---------- Messages from the admin (sent from a suggestion in the admin panel) ----------
-- One-way: the player gets a "MESSAGE FROM THE ADMIN" popup (right away if they're on the menu).
create table if not exists public.admin_messages (
  id            bigserial primary key,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  suggestion_id bigint,
  body          text not null check (char_length(body) between 1 and 500),
  created_at    timestamptz not null default now(),
  read_at       timestamptz
);
create index if not exists admin_messages_user on public.admin_messages (user_id, id desc);
alter table public.admin_messages enable row level security;
drop policy if exists "players read their admin messages" on public.admin_messages;
create policy "players read their admin messages" on public.admin_messages
  for select to authenticated using (user_id = auth.uid() or public._is_admin());
revoke all on public.admin_messages from anon, authenticated;
grant select on public.admin_messages to authenticated;
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'admin_messages') then
    alter publication supabase_realtime add table public.admin_messages;
  end if;
end $$;

create or replace function public.admin_message(uid uuid, msg text, sid bigint default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'not allowed'; end if;
  msg := btrim(coalesce(msg, ''));
  if char_length(msg) = 0 then raise exception 'TYPE A MESSAGE'; end if;
  if char_length(msg) > 500 then raise exception 'MESSAGE TOO LONG (500 MAX)'; end if;
  if not exists (select 1 from profiles where id = uid) then raise exception 'PLAYER NOT FOUND'; end if;
  insert into admin_messages (user_id, suggestion_id, body) values (uid, sid, msg);
end $$;
create or replace function public.read_admin_messages()
returns void language sql security definer set search_path = public as $$
  update admin_messages set read_at = now() where user_id = auth.uid() and read_at is null;
$$;
revoke execute on function public.admin_message(uuid, text, bigint) from public, anon;
revoke execute on function public.read_admin_messages() from public, anon;
grant execute on function public.admin_message(uuid, text, bigint) to authenticated;
grant execute on function public.read_admin_messages() to authenticated;


-- ============================================================
-- Badges: feats that each pay out once, in gold or a badge-only item.
-- Keep this list in step with BADGES in src/constants.js.
create table if not exists public.badges (
  user_id   uuid not null references public.profiles(id) on delete cascade,
  badge     text not null,
  earned_at timestamptz not null default now(),
  primary key (user_id, badge)
);
alter table public.badges enable row level security;
drop policy if exists "players see their badges" on public.badges;
create policy "players see their badges" on public.badges
  for select to authenticated using (auth.uid() = user_id);
revoke all on public.badges from anon, authenticated;
grant select on public.badges to authenticated;   -- earning only through claim_badge()

-- Claim a badge. Returns {gold: your gold now, item?: the item given, extra?: gold paid instead
-- because you already owned the item}. Win badges are checked against your real win count.
-- What each badge pays: gold, an item, or quest crates. Keep in step with BADGES in src/constants.js.
create or replace function public._badge_prize(bid text, out g int, out it text, out c int)
language plpgsql immutable as $$
begin
  g := 0; c := 0;
  case bid
    when 'tutorial' then g := 25;   when 'first_td' then g := 15;  when 'celebrate' then g := 15;
    when 'two_pt' then g := 20;     when 'hurdle' then g := 20;    when 'first_win' then g := 30;
    when 'pick6' then g := 40;      when 'chaos_win' then g := 40; when 'long_fg' then g := 50;
    when 'shutout' then g := 60;
    when 'hat_trick' then it := 'em_robot';   when 'comeback' then it := 'em_backflip';
    when 'td99' then it := 'cape_hof';        when 'ten_wins' then it := 'bg_legend';
    -- more game badges
    when 'spin_cycle' then g := 30; when 'leapfrog' then g := 30;  when 'ballhawk' then g := 40;
    when 'automatic' then g := 40;  when 'fifty' then g := 50;     when 'blowout' then g := 40;
    when 'nail_biter' then g := 30; when 'five_tds' then c := 2;
    -- quest badges (given by the quest functions, can't be claimed by hand)
    when 'quest_first' then g := 20; when 'daily_sweep' then c := 1; when 'weekly_done' then c := 1;
    when 'lucky' then g := 60;       when 'milestone_max' then c := 3;
    else g := null;
  end case;
end $$;

-- Gives a badge and its prize (once). Returns null if you already had it.
create or replace function public._award_badge(me uuid, bid text) returns json
language plpgsql security definer set search_path = public as $$
declare p record; extra int; total int;
begin
  p := _badge_prize(bid);
  if p.g is null then raise exception 'NO SUCH BADGE'; end if;
  insert into badges (user_id, badge) values (me, bid) on conflict do nothing;
  if not found then return null; end if;
  if p.it is not null then
    insert into owned_items (user_id, item, source) values (me, p.it, 'badge') on conflict do nothing;
    if not found then extra := 50; p.g := 50; end if;   -- already owned it (admin gift): 50 gold instead
  end if;
  update profiles set gold = gold + p.g, quest_crates = quest_crates + p.c where id = me returning gold into total;
  return json_build_object('badge', bid, 'gold', total, 'item', p.it, 'extra', extra, 'crates', p.c);
end $$;
revoke execute on function public._award_badge(uuid, text) from public, anon, authenticated;

create or replace function public.claim_badge(bid text) returns json
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); w int; r json;
begin
  if me is null then raise exception 'not signed in'; end if;
  if _is_banned(me) then raise exception 'BANNED PLAYERS CAN''T EARN BADGES'; end if;
  if (_badge_prize(bid)).g is null then raise exception 'NO SUCH BADGE'; end if;
  if bid in ('quest_first', 'daily_sweep', 'weekly_done', 'lucky', 'milestone_max') then
    raise exception 'NO SUCH BADGE: THAT ONE COMES FROM QUESTS';
  end if;
  select wins into w from profiles where id = me for update;
  if bid = 'first_win' and w < 1 then raise exception 'WIN A GAME FIRST'; end if;
  if bid = 'ten_wins' and w < 10 then raise exception 'WIN 10 GAMES FIRST'; end if;
  r := _award_badge(me, bid);
  if r is null then raise exception 'YOU ALREADY HAVE THAT BADGE'; end if;
  return r;
end $$;
revoke execute on function public.claim_badge(text) from public, anon;
grant execute on function public.claim_badge(text) to authenticated;

-- Gives you any badge item you earned but don't have (for example if the claim got cut off).
-- Returns the items it gave you. Safe to call every time the menu opens.
create or replace function public.sync_badge_rewards() returns text[]
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); got text[] := '{}'; it text;
begin
  if me is null then raise exception 'not signed in'; end if;
  if _is_banned(me) then return got; end if;
  for it in
    select case b.badge when 'hat_trick' then 'em_robot' when 'comeback' then 'em_backflip'
                        when 'td99' then 'cape_hof' when 'ten_wins' then 'bg_legend' end
    from badges b where b.user_id = me and b.badge in ('hat_trick', 'comeback', 'td99', 'ten_wins')
  loop
    insert into owned_items (user_id, item, source) values (me, it, 'badge') on conflict do nothing;
    if found then got := got || it; end if;
  end loop;
  return got;
end $$;
revoke execute on function public.sync_badge_rewards() from public, anon;
grant execute on function public.sync_badge_rewards() to authenticated;

-- ============================================================ ADMIN STATS
-- One call for the admin panel's STATS tab. "Today" = since midnight on the game's clock.
create or replace function public.admin_stats()
returns json language plpgsql stable security definer set search_path = public as $$
declare
  day0 timestamptz := _game_day_start();
  wk0 timestamptz := now() - interval '7 days';
  mo0 timestamptz := now() - interval '30 days';
begin
  if not _is_admin() then raise exception 'not allowed'; end if;
  return json_build_object(
    'players',        (select count(*) from profiles),
    'new_today',      (select count(*) from profiles where created_at >= day0),
    'new_week',       (select count(*) from profiles where created_at >= wk0),
    'new_month',      (select count(*) from profiles where created_at >= mo0),
    'banned',         (select count(*) from profiles where banned or coalesce(banned_until > now(), false)),
    'warned',         (select count(*) from profiles where muted_until > now()),
    'gold_total',     (select coalesce(sum(gold), 0) from profiles),
    'avg_rank',       (select round(avg(rank)::numeric, 1) from profiles),
    'top_rank',       (select max(rank) from profiles),
    'online_today',   (select count(*) from matches where created_at >= day0),
    'online_week',    (select count(*) from matches where created_at >= wk0),
    'online_live',    (select count(*) from matches where status = 'active' and greatest(p1_seen, p2_seen) > now() - interval '1 minute'),
    'ai_today',       (select count(*) from ai_games where created_at >= day0),
    'ai_week',        (select count(*) from ai_games where created_at >= wk0),
    'active_week',    (select count(distinct u) from (
                         select p1 as u from matches where created_at >= wk0
                         union select p2 from matches where created_at >= wk0
                         union select user_id from ai_games where created_at >= wk0) x),
    'dynasty_players',(select count(*) from dynasty),
    'dynasty_titles', (select coalesce(sum(champs), 0) from dynasty),
    'items_owned',    (select count(*) from owned_items),
    'signups', (select json_agg(json_build_object('day', d::date, 'n', (
                  select count(*) from profiles
                   where created_at >= (d at time zone _game_tz())
                     and created_at <  ((d + interval '1 day') at time zone _game_tz()))) order by d)
                from generate_series(date_trunc('day', now() at time zone _game_tz()) - interval '13 days',
                                     date_trunc('day', now() at time zone _game_tz()), interval '1 day') d)
  );
end $$;
revoke execute on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;

-- ============================================================ QUESTS
-- Daily quests (3, new ones every midnight on the game's clock) and weekly quests (3, new ones
-- every Monday), a milestone track of lifetime goals, and QUEST CRATES (only earned, never sold).
-- Every finished game is reported with record_quest_game(); claiming pays gold and crates.
-- Keep the quest and milestone lists in step with QUESTS / MILESTONES in src/constants.js.
alter table public.profiles add column if not exists quest_crates int not null default 0;
alter table public.profiles add column if not exists quest_game_at timestamptz;

-- id, day/week, the stat it counts, goal, gold, quest crates
create or replace function public._quest_pool()
returns table (qid text, period text, stat text, goal int, gold int, crates int) language sql immutable as $$
  values
    ('d_play3', 'day', 'games', 3, 20, 0),       ('d_win1', 'day', 'wins', 1, 25, 0),
    ('d_td3', 'day', 'tds', 3, 20, 0),           ('d_pts30', 'day', 'points', 30, 20, 0),
    ('d_hurdle2', 'day', 'hurdled', 2, 20, 0),   ('d_spin2', 'day', 'spins', 2, 20, 0),
    ('d_dance3', 'day', 'celebrated', 3, 15, 0), ('d_fg2', 'day', 'fgs', 2, 20, 0),
    ('d_int1', 'day', 'ints', 1, 25, 0),         ('d_two1', 'day', 'twoPt', 1, 20, 0),
    ('w_win10', 'week', 'wins', 10, 100, 1),     ('w_play20', 'week', 'games', 20, 80, 1),
    ('w_td25', 'week', 'tds', 25, 100, 1),       ('w_int5', 'week', 'ints', 5, 100, 1),
    ('w_fg8', 'week', 'fgs', 8, 80, 1),          ('w_hurdle12', 'week', 'hurdled', 12, 80, 1),
    ('w_pts200', 'week', 'points', 200, 100, 1), ('w_shut2', 'week', 'shutouts', 2, 120, 1)
$$;
-- Milestones: lifetime totals. track, stat, tier, goal, gold, crates, item
create or replace function public._milestones()
returns table (track text, stat text, tier int, goal int, gold int, crates int, item text) language sql immutable as $$
  values
    ('tds', 'tds', 1, 10, 50, 0, null::text),   ('tds', 'tds', 2, 50, 0, 1, null),
    ('tds', 'tds', 3, 150, 150, 0, null),       ('tds', 'tds', 4, 300, 0, 0, 'qs_endzone'),
    ('wins', 'wins', 1, 5, 50, 0, null),        ('wins', 'wins', 2, 25, 0, 1, null),
    ('wins', 'wins', 3, 50, 150, 0, null),      ('wins', 'wins', 4, 100, 0, 0, 'cape_champ'),
    ('games', 'games', 1, 10, 40, 0, null),     ('games', 'games', 2, 50, 0, 1, null),
    ('games', 'games', 3, 100, 120, 0, null),   ('games', 'games', 4, 200, 0, 0, 'qs_marathon'),
    ('ints', 'ints', 1, 5, 50, 0, null),        ('ints', 'ints', 2, 20, 0, 1, null),
    ('ints', 'ints', 3, 40, 150, 0, null),      ('ints', 'ints', 4, 75, 0, 0, 'cape_hawk'),
    ('hurdled', 'hurdled', 1, 10, 40, 0, null), ('hurdled', 'hurdled', 2, 40, 0, 1, null),
    ('hurdled', 'hurdled', 3, 100, 150, 0, null), ('hurdled', 'hurdled', 4, 200, 0, 2, null)
$$;
-- Today and this week on the game's clock
create or replace function public._quest_day() returns date language sql stable as $$
  select (now() at time zone _game_tz())::date $$;
create or replace function public._quest_week() returns date language sql stable as $$
  select date_trunc('week', now() at time zone _game_tz())::date $$;

create table if not exists public.quests (
  user_id  uuid not null references public.profiles(id) on delete cascade,
  period   text not null check (period in ('day', 'week')),
  starts   date not null,
  slot     int not null,
  qid      text not null,
  progress int not null default 0,
  claimed  boolean not null default false,
  primary key (user_id, period, starts, slot)
);
create table if not exists public.quest_totals (
  user_id uuid not null references public.profiles(id) on delete cascade,
  stat    text not null,
  total   bigint not null default 0,
  primary key (user_id, stat)
);
create table if not exists public.quest_milestones (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  track      text not null,
  tier       int not null,
  claimed_at timestamptz not null default now(),
  primary key (user_id, track, tier)
);
alter table public.quests enable row level security;
alter table public.quest_totals enable row level security;
alter table public.quest_milestones enable row level security;
drop policy if exists "players see their quests" on public.quests;
create policy "players see their quests" on public.quests for select to authenticated using (auth.uid() = user_id);
drop policy if exists "players see their totals" on public.quest_totals;
create policy "players see their totals" on public.quest_totals for select to authenticated using (auth.uid() = user_id);
drop policy if exists "players see their milestones" on public.quest_milestones;
create policy "players see their milestones" on public.quest_milestones for select to authenticated using (auth.uid() = user_id);
revoke all on public.quests, public.quest_totals, public.quest_milestones from anon, authenticated;
grant select on public.quests, public.quest_totals, public.quest_milestones to authenticated;
-- quest crates are logged with the other crates
alter table public.crate_opens drop constraint if exists crate_opens_crate_check;
alter table public.crate_opens add constraint crate_opens_crate_check check (crate in ('skin', 'ball', 'quest'));

-- Deal today's and this week's quests if they aren't there yet (3 different ones each)
create or replace function public._ensure_quests(me uuid) returns void
language plpgsql security definer set search_path = public as $$
declare d date := _quest_day(); w date := _quest_week();
begin
  if not exists (select 1 from quests where user_id = me and period = 'day' and starts = d) then
    insert into quests (user_id, period, starts, slot, qid)
    select me, 'day', d, row_number() over (), x.qid
      from (select p.qid from _quest_pool() p where p.period = 'day' order by random() limit 3) x
    on conflict do nothing;
  end if;
  if not exists (select 1 from quests where user_id = me and period = 'week' and starts = w) then
    insert into quests (user_id, period, starts, slot, qid)
    select me, 'week', w, row_number() over (), x.qid
      from (select p.qid from _quest_pool() p where p.period = 'week' order by random() limit 3) x
    on conflict do nothing;
  end if;
  delete from quests where user_id = me and starts < w - 14;   -- old ones aren't needed
end $$;
revoke execute on function public._ensure_quests(uuid) from public, anon, authenticated;

-- Everything the QUESTS screen shows
create or replace function public.my_quests() returns json
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); d date := _quest_day(); w date := _quest_week();
begin
  if me is null then raise exception 'not signed in'; end if;
  perform _ensure_quests(me);
  return json_build_object(
    'day', (select coalesce(json_agg(json_build_object('slot', q.slot, 'qid', q.qid, 'stat', p.stat, 'goal', p.goal,
               'progress', q.progress, 'claimed', q.claimed, 'gold', p.gold, 'crates', p.crates) order by q.slot), '[]')
              from quests q join _quest_pool() p on p.qid = q.qid
             where q.user_id = me and q.period = 'day' and q.starts = d),
    'week', (select coalesce(json_agg(json_build_object('slot', q.slot, 'qid', q.qid, 'stat', p.stat, 'goal', p.goal,
               'progress', q.progress, 'claimed', q.claimed, 'gold', p.gold, 'crates', p.crates) order by q.slot), '[]')
              from quests q join _quest_pool() p on p.qid = q.qid
             where q.user_id = me and q.period = 'week' and q.starts = w),
    'day_ends', ((d + 1)::timestamp at time zone _game_tz()),
    'week_ends', ((w + 7)::timestamp at time zone _game_tz()),
    'totals', (select coalesce(json_object_agg(stat, total), '{}') from quest_totals where user_id = me),
    'milestones', (select coalesce(json_agg(track || ':' || tier), '[]') from quest_milestones where user_id = me),
    'crates', (select quest_crates from profiles where id = me));
end $$;
revoke execute on function public.my_quests() from public, anon;
grant execute on function public.my_quests() to authenticated;

-- One game's numbers, each capped (a game always counts as 1 game). Only the ones above 0.
create or replace function public._quest_stats(st json) returns table (stat text, n int) language sql immutable as $$
  select * from (
    select k, least(greatest(coalesce((st ->> k)::numeric, 0), 0), cap)::int
      from (values ('wins', 1), ('tds', 12), ('points', 120), ('hurdled', 30), ('spins', 30),
                   ('celebrated', 12), ('fgs', 10), ('ints', 10), ('twoPt', 10), ('shutouts', 1)) c(k, cap)
    union all select 'games', 1) x(stat, n)
  where n > 0
$$;

-- A game just ended: add what you did to your quests and lifetime totals. Numbers are capped
-- per game, and games less than 30 seconds apart don't count. Returns my_quests().
create or replace function public.record_quest_game(st json) returns json
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); last timestamptz; d date := _quest_day(); w date := _quest_week();
begin
  if me is null then raise exception 'not signed in'; end if;
  if _is_banned(me) then raise exception 'BANNED PLAYERS CAN''T DO QUESTS'; end if;
  select quest_game_at into last from profiles where id = me for update;
  if last is not null and now() - last < interval '30 seconds' then raise exception 'TOO FAST: THAT GAME DIDN''T COUNT'; end if;
  update profiles set quest_game_at = now() where id = me;
  perform _ensure_quests(me);
  update quests q set progress = least(p.goal, q.progress + g.n)
    from _quest_pool() p, _quest_stats(st) g
   where q.user_id = me and q.qid = p.qid and p.stat = g.stat and not q.claimed
     and ((q.period = 'day' and q.starts = d) or (q.period = 'week' and q.starts = w));
  insert into quest_totals (user_id, stat, total) select me, g.stat, g.n from _quest_stats(st) g
  on conflict (user_id, stat) do update set total = quest_totals.total + excluded.total;
  return my_quests();
end $$;
revoke execute on function public.record_quest_game(json) from public, anon;
grant execute on function public.record_quest_game(json) to authenticated;

-- Claim a finished quest. Finishing all 3 daily quests gives a bonus quest crate.
-- Returns {gold, crates (you have now), got_gold, got_crates, sweep, badges: [...]}
create or replace function public.claim_quest(per text, s int) returns json
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); q record; st date; sweep boolean := false; gg int; gc int; total int; crates int;
        bs json[] := '{}'; b json;
begin
  if me is null then raise exception 'not signed in'; end if;
  if _is_banned(me) then raise exception 'BANNED PLAYERS CAN''T DO QUESTS'; end if;
  st := case per when 'day' then _quest_day() when 'week' then _quest_week() end;
  if st is null then raise exception 'NO SUCH QUEST'; end if;
  select x.*, p.goal, p.gold, p.crates into q from quests x join _quest_pool() p on p.qid = x.qid
   where x.user_id = me and x.period = per and x.starts = st and x.slot = s for update of x;
  if not found then raise exception 'NO SUCH QUEST'; end if;
  if q.claimed then raise exception 'ALREADY CLAIMED'; end if;
  if q.progress < q.goal then raise exception 'NOT DONE YET'; end if;
  update quests set claimed = true where user_id = me and period = per and starts = st and slot = s;
  gg := q.gold; gc := q.crates;
  if per = 'day' and (select count(*) from quests where user_id = me and period = 'day' and starts = st and claimed) = 3 then
    sweep := true; gc := gc + 1;
  end if;
  update profiles set gold = gold + gg, quest_crates = quest_crates + gc where id = me;
  b := _award_badge(me, 'quest_first'); if b is not null then bs := bs || b; end if;
  if sweep then b := _award_badge(me, 'daily_sweep'); if b is not null then bs := bs || b; end if; end if;
  if per = 'week' then b := _award_badge(me, 'weekly_done'); if b is not null then bs := bs || b; end if; end if;
  select gold, quest_crates into total, crates from profiles where id = me;
  return json_build_object('gold', total, 'crates', crates, 'got_gold', gg, 'got_crates', gc, 'sweep', sweep, 'badges', array_to_json(bs));
end $$;
revoke execute on function public.claim_quest(text, int) from public, anon;
grant execute on function public.claim_quest(text, int) to authenticated;

-- Claim a milestone tier you reached. An item you already own pays 100 gold instead.
create or replace function public.claim_milestone(tr text, ti int) returns json
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); m record; have bigint; extra int; total int; crates int; bs json[] := '{}'; b json;
begin
  if me is null then raise exception 'not signed in'; end if;
  if _is_banned(me) then raise exception 'BANNED PLAYERS CAN''T DO QUESTS'; end if;
  select * into m from _milestones() x where x.track = tr and x.tier = ti;
  if not found then raise exception 'NO SUCH MILESTONE'; end if;
  perform 1 from profiles where id = me for update;
  select coalesce((select t.total from quest_totals t where t.user_id = me and t.stat = m.stat), 0) into have;
  if have < m.goal then raise exception 'NOT DONE YET'; end if;
  insert into quest_milestones (user_id, track, tier) values (me, tr, ti) on conflict do nothing;
  if not found then raise exception 'ALREADY CLAIMED'; end if;
  if m.item is not null then
    insert into owned_items (user_id, item, source) values (me, m.item, 'quest') on conflict do nothing;
    if not found then extra := 100; end if;
  end if;
  update profiles set gold = gold + m.gold + coalesce(extra, 0), quest_crates = quest_crates + m.crates where id = me
  returning gold, quest_crates into total, crates;
  if (select count(*) from quest_milestones where user_id = me and track = tr) = (select count(*) from _milestones() x where x.track = tr) then
    b := _award_badge(me, 'milestone_max'); if b is not null then bs := bs || b; end if;
    select gold, quest_crates into total, crates from profiles where id = me;
  end if;
  return json_build_object('gold', total, 'crates', crates, 'item', m.item, 'extra', extra,
                           'got_gold', m.gold, 'got_crates', m.crates, 'badges', array_to_json(bs));
end $$;
revoke execute on function public.claim_milestone(text, int) from public, anon;
grant execute on function public.claim_milestone(text, int) to authenticated;

-- Open a quest crate: common 55% = 40-80 gold, rare 33% = ALL-STAR skin or cape,
-- legendary 12% = MVP skin or cape. An item you already own gives 60 gold instead.
create or replace function public.open_quest_crate() returns json
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n int; roll double precision := random(); rarity text; pick text;
        g int := 0; dup boolean := false; total int; b json;
begin
  if me is null then raise exception 'not signed in'; end if;
  if _is_banned(me) then raise exception 'BANNED PLAYERS CAN''T OPEN CRATES'; end if;
  select quest_crates into n from profiles where id = me for update;
  if n < 1 then raise exception 'NO QUEST CRATES: FINISH QUESTS TO EARN THEM'; end if;
  if roll < 0.55 then rarity := 'common'; pick := 'gold'; g := 40 + floor(random() * 41)::int;
  elsif roll < 0.88 then rarity := 'rare'; pick := (array['qs_allstar', 'cape_allstar'])[1 + floor(random() * 2)::int];
  else rarity := 'legendary'; pick := (array['qs_mvp', 'cape_mvp'])[1 + floor(random() * 2)::int];
  end if;
  if pick <> 'gold' then
    insert into owned_items (user_id, item, source) values (me, pick, 'crate') on conflict do nothing;
    if not found then dup := true; g := 60; end if;
  end if;
  update profiles set quest_crates = quest_crates - 1, gold = gold + g where id = me returning gold, quest_crates into total, n;
  insert into crate_opens (user_id, crate, item, rarity, refund) values (me, 'quest', pick, rarity, case when dup then g else 0 end);
  if rarity = 'legendary' then b := _award_badge(me, 'lucky'); end if;
  if b is not null then select gold into total from profiles where id = me; end if;
  return json_build_object('item', pick, 'rarity', rarity, 'gold_won', g, 'duplicate', dup, 'gold', total, 'crates', n,
                           'badges', case when b is null then '[]'::json else json_build_array(b) end);
end $$;
revoke execute on function public.open_quest_crate() from public, anon;
grant execute on function public.open_quest_crate() to authenticated;

-- ============================================================
-- BLOCK MINE EVENT (until Jan 31 at midnight, game clock). Items you get stay forever.
-- Pick a free starter miner (PROSPECTOR PIP or DIGGER DOT) and get the free WOODEN PICKAXE ball.
-- Walk the village, dig down into the mine and break ores for GEMS: coal 1, copper 2, iron 3, gold 4,
-- diamond 5. Spend gems on pickaxe upgrades (faster mining), the SKIN TRADER and the ARMOR TRADER.
-- Mining happens in the game; the database checks you can't mine faster than your pickaxe allows
-- and caps gems at 300 a day.
-- ============================================================
create or replace function public._bm_end() returns timestamptz language sql immutable as $$
  select timestamptz '2027-02-01 06:00:00+00'   -- Jan 31 midnight on the game clock
$$;
create table if not exists public.bm_players (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  skin        text not null check (skin in ('bm_pip', 'bm_dot')),   -- the miner you play as in the event
  gems        int not null default 0 check (gems >= 0),
  gems_total  int not null default 0,                               -- every gem ever mined
  gems_day    date,
  gems_today  int not null default 0,
  last_mine   timestamptz,
  created_at  timestamptz not null default now()
);
-- ACACIA BOAT race (at the dock in the village): best time, paid races today, when the last race ended
alter table public.bm_players add column if not exists race_best numeric;
alter table public.bm_players add column if not exists race_day date;
alter table public.bm_players add column if not exists race_today int not null default 0;
alter table public.bm_players add column if not exists race_last timestamptz;
alter table public.bm_players enable row level security;
drop policy if exists "players read their miner" on public.bm_players;
create policy "players read their miner" on public.bm_players for select to authenticated using (user_id = auth.uid());
revoke all on public.bm_players from anon, authenticated;
grant select on public.bm_players to authenticated;

-- Seconds a WOODEN pickaxe takes to break each ore (src/blockmine.js uses the same numbers)
create or replace function public._bm_ore(ore text, out gems int, out secs numeric) language sql immutable as $$
  select g, s from (values ('coal', 1, 1.6), ('copper', 2, 2.4), ('iron', 3, 3.2), ('gold', 4, 4.2), ('diamond', 5, 5.5)) v(o, g, s) where o = ore
$$;
-- How much faster each pickaxe tier mines (wooden, stone, copper, iron, gold, diamond)
create or replace function public._bm_speed(lvl int) returns numeric language sql immutable as $$
  select (array[1.0, 1.4, 1.8, 2.3, 2.9, 3.6])[lvl + 1]
$$;
-- Gem prices: pickaxe upgrades (to level 1..5) and the two traders
create or replace function public._bm_pick_cost(lvl int) returns int language sql immutable as $$
  select (array[10, 20, 35, 55, 80])[lvl]
$$;
create or replace function public._bm_price(item text) returns int language sql immutable as $$
  select p from (values ('bm_drake', 100), ('bm_lurker', 90), ('bm_boneking', 80), ('bm_golem', 70), ('bm_shroom', 50),
    ('bm_shambler', 35), ('bm_cow', 25), ('bm_sheep', 15), ('ball_gem', 45), ('ball_dyn', 30), ('ball_magma', 20),
    ('cape_drake', 60), ('cape_ore', 40), ('cape_cave', 30), ('armor_wood', 25)) v(i, p) where i = item
$$;

-- Your event state (null = you haven't picked a miner yet)
create or replace function public.bm_state() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('skin', b.skin, 'gems', b.gems, 'gems_total', b.gems_total,
           'gems_today', case when b.gems_day = (now() at time zone _game_tz())::date then b.gems_today else 0 end,
           'cap', 300, 'pick_level', p.pick_level, 'armor_level', p.armor_level, 'armor_wins', p.armor_wins,
           'open', now() < _bm_end(), 'race_best', b.race_best,
           'races_today', case when b.race_day = (now() at time zone _game_tz())::date then b.race_today else 0 end)
    from bm_players b join profiles p on p.id = b.user_id where b.user_id = auth.uid()
$$;

-- Pick your free starter miner. Also gives the free WOODEN PICKAXE ball.
create or replace function public.bm_join(pick text) returns json
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not signed in'; end if;
  if now() >= _bm_end() then raise exception 'THE BLOCK MINE EVENT IS OVER'; end if;
  if pick is null or pick not in ('bm_pip', 'bm_dot') then raise exception 'PICK ONE OF THE TWO MINERS'; end if;
  insert into bm_players (user_id, skin) values (me, pick) on conflict do nothing;
  if not found then raise exception 'YOU ALREADY PICKED YOUR MINER'; end if;
  insert into owned_items (user_id, item, source) values (me, pick, 'event'), (me, 'ball_pickaxe', 'event') on conflict do nothing;
  return bm_state();
end $$;

-- Break an ore: adds its gems. Refused if it came faster than your pickaxe can break it.
create or replace function public.bm_mine(ore text) returns json
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); b bm_players; o record; lvl int; today date := (now() at time zone _game_tz())::date; n int;
begin
  if me is null then raise exception 'not signed in'; end if;
  if now() >= _bm_end() then raise exception 'THE BLOCK MINE EVENT IS OVER'; end if;
  select * into o from _bm_ore(ore);
  if o.gems is null then raise exception 'NOT AN ORE'; end if;
  select * into b from bm_players where user_id = me for update;
  if b.user_id is null then raise exception 'PICK YOUR MINER FIRST'; end if;
  select pick_level into lvl from profiles where id = me;
  if b.last_mine is not null and now() - b.last_mine < make_interval(secs => (o.secs / _bm_speed(lvl) * 0.5)::double precision) then
    raise exception 'TOO FAST';
  end if;
  n := case when b.gems_day = today then b.gems_today else 0 end;
  if n >= 300 then raise exception 'YOU MINED 300 GEMS TODAY. THE MINE OPENS AGAIN AT MIDNIGHT'; end if;
  update bm_players set gems = gems + o.gems, gems_total = gems_total + o.gems, gems_day = today,
         gems_today = n + o.gems, last_mine = now()
   where user_id = me;
  return bm_state();
end $$;

-- Upgrade your pickaxe with gems: stone 10, copper 20, iron 35, gold 55, diamond 80
create or replace function public.bm_upgrade_pick() returns json
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); lvl int; cost int; g int;
begin
  if me is null then raise exception 'not signed in'; end if;
  if now() >= _bm_end() then raise exception 'THE BLOCK MINE EVENT IS OVER'; end if;
  select gems into g from bm_players where user_id = me for update;
  if g is null then raise exception 'PICK YOUR MINER FIRST'; end if;
  select pick_level into lvl from profiles where id = me for update;
  if lvl >= 5 then raise exception 'YOUR PICKAXE IS ALREADY DIAMOND'; end if;
  cost := _bm_pick_cost(lvl + 1);
  if g < cost then raise exception 'NOT ENOUGH GEMS: YOU NEED % MORE', cost - g; end if;
  update bm_players set gems = gems - cost where user_id = me;
  update profiles set pick_level = lvl + 1 where id = me;
  return bm_state();
end $$;

-- Buy from the SKIN TRADER or the ARMOR TRADER with gems
create or replace function public.bm_buy(item text) returns json
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); price int := _bm_price(item); g int;
begin
  if me is null then raise exception 'not signed in'; end if;
  if now() >= _bm_end() then raise exception 'THE BLOCK MINE EVENT IS OVER'; end if;
  if price is null then raise exception 'THE TRADERS DON''T SELL THAT'; end if;
  select gems into g from bm_players where user_id = me for update;
  if g is null then raise exception 'PICK YOUR MINER FIRST'; end if;
  if exists (select 1 from owned_items where user_id = me and owned_items.item = bm_buy.item) then raise exception 'YOU ALREADY OWN THAT'; end if;
  if g < price then raise exception 'NOT ENOUGH GEMS: YOU NEED % MORE', price - g; end if;
  update bm_players set gems = gems - price where user_id = me;
  insert into owned_items (user_id, item, source) values (me, item, 'event');
  if item = 'armor_wood' then update profiles set armor_on = true where id = me; end if;
  return bm_state();
end $$;

-- Use one unlocked armor upgrade (wooden -> stone -> copper -> iron -> gold -> diamond -> dark steel)
create or replace function public.upgrade_armor() returns int
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); lvl int;
begin
  if me is null then raise exception 'not signed in'; end if;
  update profiles set armor_level = armor_level + 1
   where id = me and armor_level < least(armor_wins, 6)
     and exists (select 1 from owned_items where user_id = me and item = 'armor_wood')
   returning armor_level into lvl;
  if lvl is null then raise exception 'WIN AN ONLINE GAME TO UNLOCK THE NEXT UPGRADE'; end if;
  return lvl;
end $$;

revoke execute on function public.bm_state() from public, anon;
revoke execute on function public.bm_join(text) from public, anon;
revoke execute on function public.bm_mine(text) from public, anon;
revoke execute on function public.bm_upgrade_pick() from public, anon;
revoke execute on function public.bm_buy(text) from public, anon;
revoke execute on function public.upgrade_armor() from public, anon;
grant execute on function public.bm_state() to authenticated;
grant execute on function public.bm_join(text) to authenticated;
grant execute on function public.bm_mine(text) to authenticated;
grant execute on function public.bm_upgrade_pick() to authenticated;
grant execute on function public.bm_buy(text) to authenticated;
grant execute on function public.upgrade_armor() to authenticated;

-- ACACIA BOAT race: the browser reports a finished race (time in seconds; place + racers for live races).
-- Gems: 10 at 40s or faster down to 3 at 90s+, +5 for winning a live race of 2-4 boats; the first 10 races
-- a day pay. Finishing under 60s unlocks the free ACACIA BOAT ball. Times under 25s aren't possible, and a
-- new race can't end sooner than the time it took (like the mining speed check).
create or replace function public.bm_race_finish(secs numeric, place int, racers int) returns json
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); b bm_players; today date := (now() at time zone _game_tz())::date; n int; g int := 0;
        won boolean := false; unlocked boolean := false;
begin
  if me is null then raise exception 'not signed in'; end if;
  if now() >= _bm_end() then raise exception 'THE BLOCK MINE EVENT IS OVER'; end if;
  select * into b from bm_players where user_id = me for update;
  if b.user_id is null then raise exception 'PICK YOUR MINER FIRST'; end if;
  if secs is null or secs < 25 or secs > 900 then raise exception 'THAT TIME ISN''T POSSIBLE'; end if;
  if b.race_last is not null and now() - b.race_last < make_interval(secs => (secs * 0.8)::double precision) then
    raise exception 'TOO FAST';
  end if;
  n := case when b.race_day = today then b.race_today else 0 end;
  if n < 10 then
    g := greatest(3, least(10, round(10 - (secs - 40) * 7.0 / 50)))::int;
    if place = 1 and racers between 2 and 4 then g := g + 5; won := true; end if;
  end if;
  update bm_players set gems = gems + g, gems_total = gems_total + g, race_day = today, race_today = least(10, n + 1),
         race_best = least(coalesce(race_best, secs), round(secs, 2)), race_last = now()
   where user_id = me;
  if secs < 60 and not exists (select 1 from owned_items where user_id = me and item = 'ball_boat') then
    insert into owned_items (user_id, item, source) values (me, 'ball_boat', 'bm_race') on conflict do nothing;
    unlocked := true;
  end if;
  return json_build_object('gems', g, 'won', won, 'paid', n < 10, 'unlocked', unlocked, 'state', bm_state());
end $$;

-- The dock's TOP 10 fastest times
create or replace function public.bm_race_board()
returns table (name text, best numeric) language sql stable security definer set search_path = public as $$
  select p.display_name, b.race_best from bm_players b join profiles p on p.id = b.user_id
   where b.race_best is not null and not coalesce(p.banned, false)
   order by b.race_best, b.user_id limit 10
$$;
revoke execute on function public.bm_race_finish(numeric, int, int) from public, anon;
revoke execute on function public.bm_race_board() from public, anon;
grant execute on function public.bm_race_finish(numeric, int, int) to authenticated;
grant execute on function public.bm_race_board() to authenticated;

-- =====================================================================
-- GAME REPLAYS (admin only): every game is recorded (online, vs the computer, Dynasty).
-- The host's browser (or the player's, vs the computer) uploads the recording when the game ends
-- (or when they leave after 30+ seconds). data = gzip'd JSON frames, base64 ('g:' prefix) or plain JSON ('j:').
-- Kept: each player's 10 newest games, nothing older than 14 days. Only admins can list or watch them.
-- =====================================================================
create table if not exists public.replays (
  id          bigserial primary key,
  match_id    uuid,
  p1          uuid not null references public.profiles(id) on delete cascade,  -- team A (host / the player vs the computer)
  p2          uuid references public.profiles(id) on delete cascade,           -- team B (null = the computer)
  p1_name     text not null,
  p2_name     text not null,
  kind        text not null,            -- 'ranked' | 'challenge' | 'showdown' | 'ai_easy'.. | 'dynasty'
  mode        text not null default 'full',
  score_a     int not null default 0,
  score_b     int not null default 0,
  finished    boolean not null default true,  -- false = someone left before the end
  secs        int not null default 0,
  data        text not null,
  created_at  timestamptz not null default now()
);
create index if not exists replays_p1_idx on public.replays (p1, created_at desc);
create index if not exists replays_p2_idx on public.replays (p2, created_at desc);
alter table public.replays enable row level security;
-- no policies: only the functions below touch this table

create or replace function public._replay_prune(uid uuid)
returns void language sql security definer set search_path = public as $$
  delete from replays where created_at < now() - interval '14 days';
  -- a game goes once it's not in the 10 newest of either player
  delete from replays r
   where (r.p1 = uid or r.p2 = uid)
     and r.id not in (select x.id from replays x where x.p1 = r.p1 or x.p2 = r.p1 order by x.created_at desc, x.id desc limit 10)
     and (r.p2 is null or r.id not in (select x.id from replays x where x.p1 = r.p2 or x.p2 = r.p2 order by x.created_at desc, x.id desc limit 10));
$$;

-- Save a recording. Online games: only the host (p1 of the match) can save, once per match.
-- Games vs the computer: saved as the caller's game. Max 3 MB, games under 20 seconds are skipped.
create or replace function public.save_replay(mid uuid, opp_name text, k text, md text, sa int, sb int, fin boolean, secs int, d text)
returns bigint language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); m matches; rid bigint; nm text;
begin
  if me is null then raise exception 'not signed in'; end if;
  if d is null or length(d) > 3000000 or left(d, 2) not in ('g:', 'j:') then raise exception 'bad replay'; end if;
  if coalesce(secs, 0) < 20 then return null; end if;
  -- no more than 1 upload a minute per player
  if exists (select 1 from replays where p1 = me and created_at > now() - interval '60 seconds') then return null; end if;
  select display_name into nm from profiles where id = me;
  if mid is not null then
    select * into m from matches where id = mid;
    if m.id is null or m.p1 <> me then raise exception 'not your game'; end if;
    if exists (select 1 from replays where match_id = mid) then return null; end if;
    insert into replays (match_id, p1, p2, p1_name, p2_name, kind, mode, score_a, score_b, finished, secs, data)
      values (mid, m.p1, m.p2, coalesce(nm, '?'), coalesce((select display_name from profiles where id = m.p2), '?'),
              m.kind, m.mode, greatest(0, sa), greatest(0, sb), coalesce(fin, false), secs, d)
      returning id into rid;
    perform _replay_prune(m.p2);
  else
    if k is null or k !~ '^(ai_(easy|medium|hard|insane)|dynasty|party)$' then raise exception 'bad kind'; end if;
    insert into replays (p1, p1_name, p2_name, kind, mode, score_a, score_b, finished, secs, data)
      values (me, coalesce(nm, '?'), left(coalesce(opp_name, 'CPU'), 30), k, coalesce(md, 'full'), greatest(0, sa), greatest(0, sb), coalesce(fin, false), secs, d)
      returning id into rid;
  end if;
  perform _replay_prune(me);
  return rid;
end $$;

-- Admin: a player's saved games (search by name), newest first, without the recording itself
create or replace function public.admin_replays(q text)
returns table (id bigint, created_at timestamptz, p1 uuid, p2 uuid, p1_name text, p2_name text, kind text, mode text,
               score_a int, score_b int, finished boolean, secs int, kb int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'not allowed'; end if;
  return query
    select r.id, r.created_at, r.p1, r.p2, r.p1_name, r.p2_name, r.kind, r.mode, r.score_a, r.score_b, r.finished, r.secs, (length(r.data) / 1024)::int
      from replays r
     where coalesce(q, '') = ''
        or exists (select 1 from profiles p where (p.id = r.p1 or p.id = r.p2)
                     and (p.username ilike '%' || q || '%' or p.display_name ilike '%' || q || '%'))
     order by r.created_at desc
     limit 60;
end $$;

-- Admin: one recording
create or replace function public.admin_replay(rid bigint)
returns text language plpgsql stable security definer set search_path = public as $$
begin
  if not _is_admin() then raise exception 'not allowed'; end if;
  return (select data from replays where id = rid);
end $$;

revoke execute on function public._replay_prune(uuid) from public, anon, authenticated;
grant execute on function public.save_replay(uuid, text, text, text, int, int, boolean, int, text) to authenticated;
grant execute on function public.admin_replays(text) to authenticated;
grant execute on function public.admin_replay(bigint) to authenticated;

-- ============================================================
-- PLAYER OF THE DAY / WEEK / MONTH (game clock). Counts finished online games (ranked + duels) and
-- Hard games vs the computer (not Dynasty). Score = record (win +30, tie +10, loss -10)
-- + points scored + point difference. Needs 2 games for a day, 5 for a week, 15 for a month.
-- The winner is the best player of the last FINISHED day/week (Mon-Sun)/month; "leader" = so far this one.
-- ============================================================
create index if not exists matches_finished_at on public.matches (finished_at);
create index if not exists ai_games_finished_at on public.ai_games (finished_at);
create or replace function public._potp_top(t0 timestamptz, t1 timestamptz, need int) returns json
language sql stable security definer set search_path = public as $$
  with g as (
    select p1 as uid, (winner = p1)::int as w, (winner is not null and winner <> p1)::int as l, (winner is null)::int as t,
           p1_score as pts, p1_score - p2_score as diff
      from matches where status = 'finished' and finished_at >= t0 and finished_at < t1
    union all
    select p2, (winner = p2)::int, (winner is not null and winner <> p2)::int, (winner is null)::int,
           p2_score, p2_score - p1_score
      from matches where status = 'finished' and finished_at >= t0 and finished_at < t1
    union all
    select user_id, (result = 'win')::int, (result = 'loss')::int, (result = 'tie')::int,
           coalesce(my_score, 0), coalesce(my_score, 0) - coalesce(ai_score, 0)
      from ai_games where level = 'hard' and stage is null and status = 'finished' and result in ('win', 'loss', 'tie')
       and finished_at >= t0 and finished_at < t1
  ), s as (
    select uid, count(*)::int as games, sum(w)::int as w, sum(l)::int as l, sum(t)::int as t, sum(pts)::int as pts, sum(diff)::int as diff,
           (30 * sum(w) + 10 * sum(t) - 10 * sum(l) + sum(pts) + sum(diff))::int as score
      from g group by uid having count(*) >= need
  )
  select json_build_object('id', p.id, 'name', p.display_name, 'username', p.username, 'color', p.jersey_color,
           'games', s.games, 'w', s.w, 'l', s.l, 't', s.t, 'pts', s.pts, 'diff', s.diff, 'score', s.score)
    from s join profiles p on p.id = s.uid
   where not _is_banned(p.id)
   order by s.score desc, s.w desc, s.diff desc, p.created_at asc
   limit 1
$$;
revoke execute on function public._potp_top(timestamptz, timestamptz, int) from public, anon, authenticated;

create or replace function public.players_of_the_period() returns json
language plpgsql stable security definer set search_path = public as $$
declare
  tz text := _game_tz();
  loc timestamp := now() at time zone tz;
  d0 timestamp := date_trunc('day', loc);
  w0 timestamp := date_trunc('week', loc);     -- Monday
  m0 timestamp := date_trunc('month', loc);
  fut timestamptz := now() + interval '1 day';
begin
  return json_build_object(
    'day',   json_build_object('winner', _potp_top((d0 - interval '1 day') at time zone tz, d0 at time zone tz, 2), 'leader', _potp_top(d0 at time zone tz, fut, 2)),
    'week',  json_build_object('winner', _potp_top((w0 - interval '7 days') at time zone tz, w0 at time zone tz, 5), 'leader', _potp_top(w0 at time zone tz, fut, 5)),
    'month', json_build_object('winner', _potp_top((m0 - interval '1 month') at time zone tz, m0 at time zone tz, 15), 'leader', _potp_top(m0 at time zone tz, fut, 15)));
end $$;
revoke execute on function public.players_of_the_period() from public;
grant execute on function public.players_of_the_period() to anon, authenticated;

-- ============================================================
-- ---------- PARTIES + THE FIELD LOBBY ----------
-- Up to 3 players form a party (invite from the online list, 30 seconds to say JOIN). The leader (slot 1, crown)
-- picks the mode, everyone presses READY, then the leader's game queues. Two queued players/parties in the same
-- mode play each other; after 5 seconds with nobody, the party plays Hard bots (lobby_bots) with full ranked rewards.
-- Solo vs solo still makes a normal 1v1 'matches' game. Anything with a party is a 'team_matches' game:
-- team A = the host's side (host = A's leader, runs the game), team B = the other side (empty = bots).
create table if not exists public.parties (
  id         uuid primary key default gen_random_uuid(),
  leader     uuid not null references public.profiles(id) on delete cascade,
  mode       text not null default 'full' check (mode in ('full','ot','chaos')),
  state      text not null default 'lobby' check (state in ('lobby','queue','game')),
  match_id   uuid,
  created_at timestamptz not null default now()
);
create table if not exists public.party_members (
  user_id    uuid primary key references public.profiles(id) on delete cascade,  -- one party at a time
  party_id   uuid not null references public.parties(id) on delete cascade,
  slot       int not null check (slot between 0 and 3),   -- 1 = leader (red circle), 2 = blue, 3 = green
  ready      boolean not null default false,
  seen       timestamptz not null default now(),
  joined_at  timestamptz not null default now()
);
create index if not exists party_members_party on public.party_members (party_id);
alter table public.parties enable row level security;
alter table public.party_members enable row level security;
revoke all on public.parties from anon, authenticated;        -- only through the functions below
revoke all on public.party_members from anon, authenticated;

create table if not exists public.party_invites (
  id         uuid primary key default gen_random_uuid(),
  party_id   uuid not null references public.parties(id) on delete cascade,
  from_id    uuid not null references public.profiles(id) on delete cascade,
  to_id      uuid not null references public.profiles(id) on delete cascade,
  from_name  text not null,
  status     text not null default 'pending' check (status in ('pending','accepted','declined','cancelled')),
  created_at timestamptz not null default now()
);
create index if not exists party_invites_to on public.party_invites (to_id, created_at desc);
alter table public.party_invites enable row level security;
drop policy if exists "players see their party invites" on public.party_invites;
create policy "players see their party invites" on public.party_invites
  for select to authenticated using (auth.uid() in (from_id, to_id));
revoke all on public.party_invites from anon, authenticated;
grant select on public.party_invites to authenticated;
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'party_invites') then
    execute 'alter publication supabase_realtime add table public.party_invites';
  end if;
end $$;

create table if not exists public.team_matches (
  id          uuid primary key default gen_random_uuid(),
  host        uuid not null references public.profiles(id) on delete cascade,  -- team A's leader: runs the game
  a_ids       uuid[] not null,                -- team A in slot order (leader first)
  b_ids       uuid[] not null default '{}',   -- team B in slot order; empty = Hard bots
  joined      uuid[] not null default '{}',
  quit_ids    uuid[] not null default '{}',   -- members who left early (already took their loss)
  kind        text not null default 'team' check (kind in ('team','bots','challenge')),
  mode        text not null default 'full' check (mode in ('full','ot','chaos')),
  status      text not null default 'active' check (status in ('active','finished')),
  a_score     int not null default 0,
  b_score     int not null default 0,
  win_side    text check (win_side in ('A','B')),
  a_seen      timestamptz not null default now(),
  b_seen      timestamptz not null default now(),
  results     jsonb not null default '{}',    -- { user id: { r: win|loss|tie|quit, d: rank change, g: gold } }
  rewarded    boolean not null default true,
  boost       int not null default 1,
  created_at  timestamptz not null default now(),
  finished_at timestamptz
);
-- bots games: the computer level the leader picked (rewards scale: easy 0, medium 0.5x, hard 1x, insane 1.5x)
alter table public.team_matches add column if not exists level text not null default 'hard';
alter table public.team_matches drop constraint if exists team_matches_level_valid;
alter table public.team_matches add constraint team_matches_level_valid check (level in ('easy','medium','hard','insane'));
create index if not exists team_matches_finished_at on public.team_matches (finished_at);
create index if not exists team_matches_active on public.team_matches (status, created_at);
alter table public.team_matches enable row level security;
drop policy if exists "players see their team matches" on public.team_matches;
create policy "players see their team matches" on public.team_matches
  for select to authenticated using (auth.uid() = any(a_ids) or auth.uid() = any(b_ids));
revoke all on public.team_matches from anon, authenticated;
grant select on public.team_matches to authenticated;

alter table public.match_queue add column if not exists party_id uuid;
alter table public.challenges add column if not exists team_mid uuid;  -- set when a VS made a party game

create or replace function public._party_of(uid uuid) returns uuid language sql stable security definer set search_path = public as $$
  select party_id from party_members where user_id = uid
$$;
create or replace function public._party_ids(pid uuid) returns uuid[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(user_id order by slot, joined_at), '{}') from party_members where party_id = pid
$$;
revoke execute on function public._party_of(uuid) from public, anon, authenticated;
revoke execute on function public._party_ids(uuid) from public, anon, authenticated;

-- Tidy a party: a party of 1 is just a solo player (deleted); the leader is slot 1, the rest 2 and 3 in order
create or replace function public._party_fix(pid uuid) returns void language plpgsql security definer set search_path = public as $$
declare n int; ldr uuid; r record; i int := 2;
begin
  select count(*) into n from party_members where party_id = pid;
  if n <= 1 then
    delete from match_queue where party_id = pid;
    delete from party_members where party_id = pid;
    delete from parties where id = pid;
    return;
  end if;
  select leader into ldr from parties where id = pid;
  if ldr is null or not exists (select 1 from party_members where party_id = pid and user_id = ldr) then
    select user_id into ldr from party_members where party_id = pid order by slot, joined_at limit 1;
    update parties set leader = ldr where id = pid;
  end if;
  update party_members set slot = 1 where party_id = pid and user_id = ldr;
  for r in select user_id from party_members where party_id = pid and user_id <> ldr order by slot, joined_at loop
    update party_members set slot = i where user_id = r.user_id;
    i := i + 1;
  end loop;
end $$;
revoke execute on function public._party_fix(uuid) from public, anon, authenticated;

create or replace function public._party_remove(uid uuid) returns void language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  select party_id into pid from party_members where user_id = uid;
  if pid is null then return; end if;
  delete from party_members where user_id = uid;
  update party_members set ready = false where party_id = pid;
  update parties set state = 'lobby' where id = pid and state = 'queue';
  delete from match_queue where party_id = pid;
  update party_invites set status = 'cancelled' where status = 'pending' and (from_id = uid or (party_id = pid and to_id = uid));
  perform _party_fix(pid);
end $$;
revoke execute on function public._party_remove(uuid) from public, anon, authenticated;

-- A party whose game is over goes back to the lobby (nobody ready)
create or replace function public._party_sync(pid uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if pid is null then return; end if;
  -- a party game whose leaders both went quiet for a minute gets settled first
  if exists (select 1 from parties p where p.id = pid and p.state = 'game') then perform _team_stale(); end if;
  if exists (select 1 from parties p where p.id = pid and p.state = 'game'
               and not exists (select 1 from team_matches t where t.id = p.match_id and t.status = 'active')) then
    update parties set state = 'lobby', match_id = null where id = pid;
    update party_members set ready = false where party_id = pid;
  end if;
end $$;
revoke execute on function public._party_sync(uuid) from public, anon, authenticated;

-- Everything the lobby needs, polled every couple of seconds (also keeps you in the party while you're away in a game)
create or replace function public.party_state() returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); pid uuid; p parties; r record;
begin
  if me is null then return null; end if;
  select party_id into pid from party_members where user_id = me;
  if pid is null then return null; end if;
  update party_members set seen = now() where user_id = me;
  perform _party_sync(pid);
  select * into p from parties where id = pid for update;
  if p.state <> 'game' then
    -- players who closed the game (25 seconds) leave the party
    for r in select user_id from party_members where party_id = pid and user_id <> me and seen < now() - interval '25 seconds' loop
      perform _party_remove(r.user_id);
    end loop;
    -- a party of 1 with no invite waiting is just you
    if exists (select 1 from parties where id = pid)
       and (select count(*) from party_members where party_id = pid) <= 1
       and not exists (select 1 from party_invites where party_id = pid and status = 'pending' and created_at > now() - interval '32 seconds') then
      perform _party_fix(pid);
    end if;
    if not exists (select 1 from parties where id = pid) then return null; end if;
    select * into p from parties where id = pid;
  end if;
  return json_build_object('id', p.id, 'leader', p.leader, 'mode', p.mode, 'state', p.state, 'match_id', p.match_id,
    'members', (select json_agg(json_build_object('id', user_id, 'slot', slot, 'ready', ready) order by slot)
                  from party_members where party_id = pid));
end $$;

-- Invite someone (anyone in the party can invite). Makes you a party if you aren't in one. Returns the invite id.
create or replace function public.party_invite(target uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); nm text; pid uuid; n int; iid uuid; st text;
begin
  if me is null then raise exception 'not signed in'; end if;
  if target is null or target = me then raise exception 'YOU CAN''T INVITE YOURSELF'; end if;
  if _is_banned(me) then raise exception 'BANNED PLAYERS CAN''T MAKE A PARTY'; end if;
  if not exists (select 1 from profiles where id = target) then raise exception 'NO SUCH PLAYER'; end if;
  if _is_banned(target) then raise exception 'THAT PLAYER CAN''T PLAY RIGHT NOW'; end if;
  if coalesce((select appear_offline from profiles where id = target), false) then raise exception 'THAT PLAYER ISN''T ONLINE'; end if;
  if exists (select 1 from party_invites where from_id = me and created_at > now() - interval '2 seconds') then
    raise exception 'SLOW DOWN';
  end if;
  pid := _party_of(me);
  perform _party_sync(pid);
  if pid is not null and _party_of(target) = pid then raise exception 'ALREADY IN YOUR PARTY'; end if;
  if pid is null then
    insert into parties (leader) values (me) returning id into pid;
    insert into party_members (user_id, party_id, slot) values (me, pid, 1);
  else
    select state into st from parties where id = pid;
    if st = 'game' then raise exception 'WAIT UNTIL YOUR GAME IS OVER'; end if;
  end if;
  select count(*) into n from party_members where party_id = pid;
  if n >= 3 then raise exception 'YOUR PARTY IS FULL (3 MAX)'; end if;
  select username into nm from profiles where id = me;
  update party_invites set status = 'cancelled' where status = 'pending' and to_id = target and party_id = pid;
  insert into party_invites (party_id, from_id, to_id, from_name) values (pid, me, target, nm) returning id into iid;
  delete from party_invites where created_at < now() - interval '1 day';
  return iid;
end $$;

-- JOIN or NO on an invite. JOIN leaves your old party and returns the new party's state.
create or replace function public.party_respond(iid uuid, accept boolean) returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); v party_invites; p parties; n int;
begin
  select * into v from party_invites where id = iid for update;
  if v.id is null or v.to_id <> me then raise exception 'not allowed'; end if;
  if v.status <> 'pending' then raise exception 'THAT INVITE WAS CANCELLED'; end if;
  if v.created_at < now() - interval '32 seconds' then
    update party_invites set status = 'cancelled' where id = iid;
    raise exception 'THAT INVITE EXPIRED';
  end if;
  if not accept then
    update party_invites set status = 'declined' where id = iid;
    return null;
  end if;
  if _is_banned(me) then raise exception 'BANNED PLAYERS CAN''T JOIN A PARTY'; end if;
  perform _party_sync(v.party_id);
  select * into p from parties where id = v.party_id for update;
  if p.id is null then raise exception 'THAT PARTY IS GONE'; end if;
  if p.state = 'game' then raise exception 'THAT PARTY IS IN A GAME. TRY AGAIN AFTER'; end if;
  if _in_game(me) then raise exception 'FINISH YOUR GAME FIRST'; end if;
  update party_invites set status = 'accepted' where id = iid;
  if _party_of(me) is distinct from p.id then
    perform _party_remove(me);
    select count(*) into n from party_members where party_id = p.id;
    if n >= 3 then raise exception 'THAT PARTY IS FULL'; end if;
    insert into party_members (user_id, party_id, slot) values (me, p.id, n + 1);
    update party_members set ready = false where party_id = p.id;
    update parties set state = 'lobby' where id = p.id and state = 'queue';
    delete from match_queue where party_id = p.id;
    perform _party_fix(p.id);
  end if;
  return party_state();
end $$;

create or replace function public.party_leave() returns void language plpgsql security definer set search_path = public as $$
begin
  perform _party_remove(auth.uid());
end $$;

-- Leader only: kick a member / give someone the crown / pick the mode (everyone has to ready again)
create or replace function public.party_kick(uid uuid) returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); pid uuid := _party_of(auth.uid());
begin
  perform _party_sync(pid);
  if pid is null or (select leader from parties where id = pid) <> me then raise exception 'ONLY THE LEADER CAN DO THAT'; end if;
  if uid = me or _party_of(uid) is distinct from pid then raise exception 'not allowed'; end if;
  if (select state from parties where id = pid) = 'game' then raise exception 'WAIT UNTIL THE GAME IS OVER'; end if;
  perform _party_remove(uid);
  return party_state();
end $$;

create or replace function public.party_promote(uid uuid) returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); pid uuid := _party_of(auth.uid());
begin
  perform _party_sync(pid);
  if pid is null or (select leader from parties where id = pid) <> me then raise exception 'ONLY THE LEADER CAN DO THAT'; end if;
  if uid = me or _party_of(uid) is distinct from pid then raise exception 'not allowed'; end if;
  if (select state from parties where id = pid) <> 'lobby' then raise exception 'WAIT UNTIL YOU''RE IN THE LOBBY'; end if;
  update party_members set slot = 0 where user_id = uid;   -- 0 sorts first, _party_fix makes it 1
  update parties set leader = uid where id = pid;
  update party_members set ready = false where party_id = pid;
  perform _party_fix(pid);
  return party_state();
end $$;

create or replace function public.party_set_mode(m text) returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); pid uuid := _party_of(auth.uid());
begin
  if m is null or m not in ('full','ot','chaos') then raise exception 'BAD MODE'; end if;
  perform _party_sync(pid);
  if pid is null or (select leader from parties where id = pid) <> me then raise exception 'ONLY THE LEADER PICKS THE MODE'; end if;
  if (select state from parties where id = pid) <> 'lobby' then raise exception 'CANCEL THE SEARCH FIRST'; end if;
  update parties set mode = m where id = pid and mode <> m;
  if found then update party_members set ready = false where party_id = pid; end if;
  return party_state();
end $$;

-- READY / NOT READY. Un-readying while the party is searching cancels the search for everyone.
create or replace function public.party_ready(r boolean) returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); pid uuid := _party_of(auth.uid()); st text;
begin
  if pid is null then return null; end if;
  perform _party_sync(pid);
  select state into st from parties where id = pid for update;
  if st = 'game' then return party_state(); end if;
  if r and st <> 'lobby' then return party_state(); end if;
  update party_members set ready = coalesce(r, false), seen = now() where user_id = me;
  if not coalesce(r, false) and st = 'queue' then
    update parties set state = 'lobby' where id = pid;
    delete from match_queue where party_id = pid;
  end if;
  return party_state();
end $$;

-- The leader (or a solo player) stops searching
create or replace function public.lobby_cancel() returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); pid uuid := _party_of(auth.uid());
begin
  delete from match_queue where user_id = me;
  if pid is not null and (select leader from parties where id = pid) = me then
    update parties set state = 'lobby' where id = pid and state = 'queue';
    update party_members set ready = false where party_id = pid;
    delete from match_queue where party_id = pid;
  end if;
end $$;

-- A game someone already made for me (I'm a solo player who got paired by someone else's search)?
create or replace function public._lobby_paired(me uuid, qmode text) returns json language plpgsql security definer set search_path = public as $$
declare mid uuid;
begin
  select id into mid from matches
   where status = 'active' and mode = qmode and kind in ('ranked','showdown') and created_at > now() - interval '60 seconds'
     and ((p1 = me and not p1_joined) or (p2 = me and not p2_joined))
   order by created_at desc limit 1;
  if mid is not null then
    update matches set p1_joined = true where id = mid and p1 = me;
    update matches set p2_joined = true where id = mid and p2 = me;
    delete from match_queue where user_id = me;
    return json_build_object('mid', mid, 'team', false);
  end if;
  select id into mid from team_matches
   where status = 'active' and host = me and created_at > now() - interval '60 seconds' and not (me = any(joined))
   order by created_at desc limit 1;
  if mid is not null then
    update team_matches set joined = joined || me where id = mid;
    delete from match_queue where user_id = me;
    return json_build_object('mid', mid, 'team', true);
  end if;
  return null;
end $$;
revoke execute on function public._lobby_paired(uuid, text) from public, anon, authenticated;

-- The lobby's search (solo players and party leaders call it every 1.5 seconds). Returns {mid, team} once paired,
-- {wait: true} if someone in the party isn't ready any more, null while searching.
create or replace function public.lobby_find(qmode text default 'full') returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); pid uuid; p parties; mkind text; mid uuid; o match_queue; ids uuid[]; oids uuid[]; j json;
begin
  if qmode is null or qmode not in ('full', 'ot', 'chaos') then raise exception 'BAD MODE'; end if;
  if me is null then raise exception 'not signed in'; end if;
  if _is_banned(me) then raise exception 'YOU ARE BANNED FROM RANKED GAMES'; end if;
  mkind := case when qmode = 'ot' then 'showdown' else 'ranked' end;
  perform pg_advisory_xact_lock(424242);
  perform _settle_stale();
  pid := _party_of(me);
  if pid is not null then
    select * into p from parties where id = pid for update;
    if p.leader <> me then raise exception 'ONLY THE PARTY LEADER CAN START'; end if;
    if p.state = 'game' and exists (select 1 from team_matches where id = p.match_id and status = 'active') then
      return json_build_object('mid', p.match_id, 'team', true);
    end if;
    if p.mode <> qmode then raise exception 'BAD MODE'; end if;
    if exists (select 1 from party_members where party_id = pid and not ready) then
      update parties set state = 'lobby' where id = pid;
      delete from match_queue where user_id = me;
      return json_build_object('wait', true);
    end if;
    update parties set state = 'queue' where id = pid;
    ids := _party_ids(pid);
  else
    j := _lobby_paired(me, qmode);
    if j is not null then return j; end if;
    ids := array[me];
  end if;

  delete from match_queue where last_seen < now() - interval '10 seconds';
  insert into match_queue (user_id, mode, party_id) values (me, qmode, pid)
    on conflict (user_id) do update set last_seen = now(), party_id = excluded.party_id,
      joined_at = case when match_queue.mode = excluded.mode then match_queue.joined_at else now() end,
      mode = excluded.mode;

  -- only the same size: solo vs solo, 2 vs 2, 3 vs 3 (the one who waited longest first)
  select * into o from match_queue q where q.user_id <> me and q.mode = qmode
     and (case when q.party_id is null then 1 else (select count(*) from party_members pm where pm.party_id = q.party_id) end) = cardinality(ids)
   order by q.joined_at limit 1;
  if o.user_id is null then return null; end if;

  if pid is null and o.party_id is null then
    -- solo vs solo: a normal 1v1 game. The player who waited longest hosts.
    insert into matches (p1, p2, p1_joined, p2_joined, kind, mode) values (o.user_id, me, false, true, mkind, qmode)
      returning id into mid;
    delete from match_queue where user_id in (me, o.user_id);
    return json_build_object('mid', mid, 'team', false);
  end if;
  oids := case when o.party_id is null then array[o.user_id] else _party_ids(o.party_id) end;
  insert into team_matches (host, a_ids, b_ids, joined, kind, mode) values (o.user_id, oids, ids, ids, 'team', qmode)
    returning id into mid;
  update parties set state = 'game', match_id = mid where id in (pid, o.party_id);
  delete from match_queue where user_id in (me, o.user_id);
  return json_build_object('mid', mid, 'team', true);
end $$;

-- 5 seconds and nobody: play Hard bots. Solo players get {solo:true} (the client starts a Hard game);
-- a party gets a bots game where every member gets ranked rewards.
drop function if exists public.lobby_bots(text);
create or replace function public.lobby_bots(qmode text default 'full', lvl text default 'hard') returns json language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); pid uuid; p parties; mid uuid; j json;
begin
  if qmode is null or qmode not in ('full', 'ot', 'chaos') then raise exception 'BAD MODE'; end if;
  if lvl is null or lvl not in ('easy', 'medium', 'hard', 'insane') then raise exception 'BAD LEVEL'; end if;
  if me is null then raise exception 'not signed in'; end if;
  if _is_banned(me) then raise exception 'YOU ARE BANNED FROM RANKED GAMES'; end if;
  perform pg_advisory_xact_lock(424242);
  pid := _party_of(me);
  if pid is null then
    j := _lobby_paired(me, qmode);       -- someone paired with me just now: play them instead
    if j is not null then return j; end if;
    delete from match_queue where user_id = me;
    return json_build_object('solo', true);
  end if;
  select * into p from parties where id = pid for update;
  if p.leader <> me then raise exception 'ONLY THE PARTY LEADER CAN START'; end if;
  if p.state = 'game' and exists (select 1 from team_matches where id = p.match_id and status = 'active') then
    return json_build_object('mid', p.match_id, 'team', true);
  end if;
  if exists (select 1 from party_members where party_id = pid and not ready) then
    update parties set state = 'lobby' where id = pid;
    delete from match_queue where user_id = me;
    return json_build_object('wait', true);
  end if;
  delete from match_queue where user_id = me;
  insert into team_matches (host, a_ids, b_ids, joined, kind, mode, level) values (me, _party_ids(pid), '{}', array[me], 'bots', p.mode, lvl)
    returning id into mid;
  update parties set state = 'game', match_id = mid where id = pid;
  return json_build_object('mid', mid, 'team', true, 'bots', true, 'level', lvl);
end $$;

-- ---------- Party games: heartbeat, results, quitting ----------
create or replace function public._team_result(mid uuid) returns json language sql stable security definer set search_path = public as $$
  select json_build_object('id', m.id, 'status', m.status, 'win_side', m.win_side, 'a_score', m.a_score, 'b_score', m.b_score,
    'a_ids', m.a_ids, 'b_ids', m.b_ids, 'host', m.host, 'kind', m.kind, 'mode', m.mode, 'results', m.results,
    'boost', m.boost, 'rewarded', m.rewarded,
    'ranks', (select json_object_agg(p.id, p.rank) from profiles p where p.id = any(m.a_ids || m.b_ids)))
  from team_matches m where m.id = mid
$$;
revoke execute on function public._team_result(uuid) from public, anon, authenticated;

-- side = 'A' / 'B' won (null = tie). Winners take 10% (+5% per 7 points of margin, max 40%) of the losing team's
-- average rank (vs bots: their own rank, like Hard), +10 gold and a pass tier. Losers lose 10%+ of their own rank.
create or replace function public._team_settle(mid uuid, side text, margin int) returns void language plpgsql security definer set search_path = public as $$
declare m team_matches; mult int := _boost(); u uuid; r int; amt int; lost int; pct numeric; avgl numeric;
        res jsonb; win_ids uuid[]; lose_ids uuid[]; capped boolean := false; sc numeric := 1; lsc numeric := 1; gw int;
begin
  select * into m from team_matches where id = mid for update;
  if m.id is null or m.status <> 'active' then return; end if;
  -- vs bots, the level the leader picked scales the rewards (win) and the loss (never more than a normal loss)
  if m.kind = 'bots' then
    sc := case m.level when 'easy' then 0 when 'medium' then 0.5 when 'insane' then 1.5 else 1 end;
    lsc := least(sc, 1);
  end if;
  res := m.results;
  if side is null then
    foreach u in array (m.a_ids || m.b_ids) loop
      continue when u = any(m.quit_ids);
      res := res || jsonb_build_object(u::text, jsonb_build_object('r', 'tie', 'd', 0, 'g', 0));
    end loop;
    update team_matches set status = 'finished', win_side = null, results = res, boost = mult, finished_at = now() where id = mid;
    return;
  end if;
  pct := least(0.10 + 0.05 * floor(greatest(margin, 0) / 7.0), 0.40);
  win_ids := case when side = 'A' then m.a_ids else m.b_ids end;
  lose_ids := case when side = 'A' then m.b_ids else m.a_ids end;
  -- party VS party (from the online list): only 3 rewarded wins a day between the same two leaders
  if m.kind = 'challenge' and (select count(*) from team_matches t
       where t.id <> mid and t.kind = 'challenge' and t.status = 'finished' and t.rewarded and t.finished_at >= _game_day_start()
         and ((t.host = m.host and t.b_ids[1] = m.b_ids[1]) or (t.host = m.b_ids[1] and t.b_ids[1] = m.host))) >= 3 then
    capped := true;
  end if;
  select avg(rank) into avgl from profiles where id = any(lose_ids);
  foreach u in array win_ids loop
    continue when u = any(m.quit_ids);
    select rank into r from profiles where id = u for update;
    gw := 0;
    if capped then
      amt := 0;
      update profiles set wins = wins + 1 where id = u;
    elsif sc = 0 then
      amt := 0;   -- Easy bots: practice, nothing changes
    else
      amt := greatest(1, round(coalesce(avgl, r) * pct * sc))::int * mult;
      gw := round(10 * sc)::int * mult;
      update profiles set rank = rank + amt, wins = wins + 1, gold = gold + gw where id = u;
      perform _xmas_win(u);
    end if;
    res := res || jsonb_build_object(u::text, jsonb_build_object('r', 'win', 'd', amt, 'g', gw));
  end loop;
  foreach u in array lose_ids loop
    continue when u = any(m.quit_ids);
    select rank into r from profiles where id = u for update;
    lost := case when capped or lsc = 0 then 0 else least(greatest(1, round(r * pct * lsc))::int * mult, greatest(r - 1, 0)) end;
    if lsc > 0 then update profiles set rank = rank - lost, losses = losses + 1 where id = u; end if;
    res := res || jsonb_build_object(u::text, jsonb_build_object('r', 'loss', 'd', -lost, 'g', 0));
  end loop;
  update team_matches set status = 'finished', win_side = side, results = res, rewarded = not capped, boost = mult,
         finished_at = now() where id = mid;
end $$;
revoke execute on function public._team_settle(uuid, text, int) from public, anon, authenticated;

-- The host (with the score) and team B's leader call this every few seconds
create or replace function public.team_heartbeat(mid uuid, sa int default null, sb int default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  update team_matches set a_seen = now(), a_score = coalesce(sa, a_score), b_score = coalesce(sb, b_score)
   where id = mid and host = auth.uid() and status = 'active';
  update team_matches set b_seen = now() where id = mid and b_ids[1] = auth.uid() and status = 'active';
end $$;

create or replace function public.finish_team_match(mid uuid, sa int, sb int) returns json language plpgsql security definer set search_path = public as $$
declare m team_matches;
begin
  select * into m from team_matches where id = mid for update;
  if m.id is null or m.host <> auth.uid() then raise exception 'not allowed'; end if;
  if m.status = 'active' then
    sa := greatest(0, least(coalesce(sa, 0), 300)); sb := greatest(0, least(coalesce(sb, 0), 300));
    update team_matches set a_score = sa, b_score = sb where id = mid;
    perform _team_settle(mid, case when sa > sb then 'A' when sb > sa then 'B' end, abs(sa - sb));
  end if;
  return _team_result(mid);
end $$;

-- QUIT. A leader quitting loses the game for their team (by the current margin). Anyone else just leaves:
-- they lose rank like a quit (10% of their rank) and their player goes back to the computer.
create or replace function public.concede_team_match(mid uuid) returns json language plpgsql security definer set search_path = public as $$
declare m team_matches; me uuid := auth.uid(); r int; lost int; mult int := _boost();
begin
  select * into m from team_matches where id = mid for update;
  if m.id is null or not (me = any(m.a_ids) or me = any(m.b_ids)) then raise exception 'not allowed'; end if;
  if m.status = 'active' then
    if me = m.host then perform _team_settle(mid, 'B', m.b_score - m.a_score);
    elsif me = m.b_ids[1] then perform _team_settle(mid, 'A', m.a_score - m.b_score);
    elsif not (me = any(m.quit_ids)) then
      select rank into r from profiles where id = me for update;
      -- (vs Easy bots leaving costs nothing; vs Medium bots half)
      lost := least(greatest(1, round(r * 0.10 * (case when m.kind = 'bots' then case m.level when 'easy' then 0 when 'medium' then 0.5 else 1 end else 1 end)))::int * mult, greatest(r - 1, 0));
      if m.kind = 'bots' and m.level = 'easy' then lost := 0; end if;
      update profiles set rank = rank - lost, losses = losses + (lost > 0)::int where id = me;
      update team_matches set quit_ids = quit_ids || me,
             results = results || jsonb_build_object(me::text, jsonb_build_object('r', 'quit', 'd', -lost, 'g', 0)) where id = mid;
    end if;
  end if;
  return _team_result(mid);
end $$;

-- The other team's leader vanished (45 seconds): claim the win
create or replace function public.claim_team_forfeit(mid uuid) returns json language plpgsql security definer set search_path = public as $$
declare m team_matches; me uuid := auth.uid();
begin
  select * into m from team_matches where id = mid for update;
  if m.id is null or cardinality(m.b_ids) = 0 or me not in (m.host, m.b_ids[1]) then raise exception 'not allowed'; end if;
  if m.status = 'active' then
    if (case when me = m.host then m.b_seen else m.a_seen end) > now() - interval '45 seconds' then
      raise exception 'opponent still connected';
    end if;
    if me = m.host then perform _team_settle(mid, 'A', m.a_score - m.b_score);
    else perform _team_settle(mid, 'B', m.b_score - m.a_score);
    end if;
  end if;
  return _team_result(mid);
end $$;

-- Abandoned party games: very old ones close with no result; otherwise the leader seen last wins
-- (a bots game whose host vanished is a loss for the party)
create or replace function public._team_stale() returns void language plpgsql security definer set search_path = public as $$
declare m team_matches;
begin
  update team_matches set status = 'finished', finished_at = now()
   where status = 'active' and created_at < now() - interval '6 hours';
  for m in select * from team_matches where status = 'active'
             and greatest(a_seen, case when cardinality(b_ids) = 0 then a_seen else b_seen end) < now() - interval '60 seconds'
             for update skip locked loop
    if cardinality(m.b_ids) = 0 or m.b_seen > m.a_seen then perform _team_settle(m.id, 'B', 0);
    else perform _team_settle(m.id, 'A', 0);
    end if;
  end loop;
end $$;
revoke execute on function public._team_stale() from public, anon, authenticated;

create or replace function public._settle_stale()
returns void language plpgsql security definer set search_path = public as $$
declare m matches;
begin
  update matches set status = 'finished', rank_moved = 0, rank_lost = 0, finished_at = now()
   where status = 'active' and created_at < now() - interval '6 hours';
  for m in select * from matches where status = 'active'
             and greatest(p1_seen, p2_seen) < now() - interval '60 seconds' for update skip locked loop
    if m.p1_seen >= m.p2_seen then perform _settle(m.id, m.p1, m.p2, 0);
    else perform _settle(m.id, m.p2, m.p1, 0);
    end if;
  end loop;
  perform _team_stale();
end $$;
revoke execute on function public._settle_stale() from public, anon, authenticated;

-- In a game right now? (1v1 or a party game, seen in the last 20 seconds)
create or replace function public._in_game(uid uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from matches where status = 'active' and (
           (p1 = uid and p1_seen > now() - interval '20 seconds') or (p2 = uid and p2_seen > now() - interval '20 seconds')))
      or exists (select 1 from team_matches where status = 'active' and a_seen > now() - interval '20 seconds'
           and (uid = any(a_ids) or uid = any(b_ids)) and not (uid = any(quit_ids)));
$$;
revoke execute on function public._in_game(uuid) from public, anon, authenticated;

-- The old queue (pages that haven't reloaded yet) never pairs with a party
create or replace function public.find_match(qmode text default 'full')
returns uuid language plpgsql security definer set search_path = public as $$
declare j json;
begin
  if _party_of(auth.uid()) is not null then raise exception 'RELOAD THE PAGE TO PLAY WITH YOUR PARTY'; end if;
  j := lobby_find(qmode);
  if j is null or coalesce((j->>'team')::boolean, false) then return null; end if;
  return (j->>'mid')::uuid;
end $$;

-- VS from the online list: the leader of a party (or a solo player) challenges a leader or a solo player.
-- If either side is a party, YES makes a party game (both whole parties, missing spots are the computer).
create or replace function public.send_challenge(target text, gmode text default 'full')
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); mine profiles; them profiles; cid uuid; pid uuid; tpid uuid;
begin
  if me is null then raise exception 'not signed in'; end if;
  if gmode is null or gmode not in ('full', 'ot', 'chaos') then raise exception 'BAD MODE'; end if;
  select * into mine from profiles where id = me;
  if _is_banned(me) then raise exception 'BANNED PLAYERS CAN''T CHALLENGE'; end if;
  target := btrim(coalesce(target, ''));
  if target = '' then raise exception 'TYPE A USERNAME'; end if;
  select * into them from profiles where lower(username) = lower(target);
  if them.id is null then select * into them from profiles where lower(display_name) = lower(target); end if;
  if them.id is null then raise exception 'NO PLAYER NAMED %', upper(target); end if;
  if them.id = me then raise exception 'YOU CAN''T CHALLENGE YOURSELF'; end if;
  if _is_banned(them.id) then raise exception '% CAN''T PLAY RIGHT NOW', upper(them.username); end if;
  if coalesce(them.appear_offline, false) then raise exception '% ISN''T ONLINE', upper(them.username); end if;
  pid := _party_of(me); tpid := _party_of(them.id);
  perform _party_sync(pid); perform _party_sync(tpid);
  if pid is not null and pid = tpid then raise exception 'THEY''RE IN YOUR PARTY'; end if;
  if pid is not null and (select leader from parties where id = pid) <> me then
    raise exception 'ONLY YOUR PARTY LEADER CAN SEND A VS';
  end if;
  if pid is not null and (select state from parties where id = pid) <> 'lobby' then raise exception 'CANCEL YOUR SEARCH FIRST'; end if;
  if tpid is not null and (select leader from parties where id = tpid) <> them.id then
    raise exception '% IS IN A PARTY. VS THEIR LEADER %', upper(them.username),
      upper((select username from profiles where id = (select leader from parties where id = tpid)));
  end if;
  perform _settle_stale();
  if _in_game(them.id) then raise exception '% IS IN A GAME. TRY AGAIN SOON', upper(them.username); end if;
  if exists (select 1 from challenges where from_id = me and created_at > now() - interval '3 seconds') then
    raise exception 'SLOW DOWN';
  end if;
  update challenges set status = 'cancelled' where from_id = me and status = 'pending';
  insert into challenges (from_id, to_id, from_name, to_name, mode)
    values (me, them.id, mine.username, them.username, gmode) returning id into cid;
  delete from challenges where created_at < now() - interval '1 day';
  return cid;
end $$;

create or replace function public.respond_challenge(cid uuid, accept boolean)
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); c challenges; mid uuid; pid uuid; fpid uuid; aids uuid[]; bids uuid[];
begin
  select * into c from challenges where id = cid for update;
  if c.id is null or c.to_id <> me then raise exception 'not allowed'; end if;
  if c.status <> 'pending' then raise exception 'THAT CHALLENGE WAS CANCELLED'; end if;
  if c.created_at < now() - interval '32 seconds' then
    update challenges set status = 'cancelled' where id = cid;
    raise exception 'THAT CHALLENGE EXPIRED';
  end if;
  if not accept then
    update challenges set status = 'declined' where id = cid;
    return null;
  end if;
  if _is_banned(me) then raise exception 'BANNED PLAYERS CAN''T PLAY'; end if;
  if _is_banned(c.from_id) then raise exception 'THAT PLAYER CAN''T PLAY RIGHT NOW'; end if;
  pid := _party_of(me); fpid := _party_of(c.from_id);
  perform _party_sync(pid); perform _party_sync(fpid);
  if pid is not null and (select leader from parties where id = pid) <> me then raise exception 'ONLY YOUR PARTY LEADER CAN SAY YES'; end if;
  if pid is not null and (select state from parties where id = pid) = 'game' then raise exception 'YOUR PARTY IS IN A GAME'; end if;
  if fpid is not null and (select state from parties where id = fpid) = 'game' then raise exception 'THEIR PARTY IS IN A GAME'; end if;
  if pid is null and fpid is null then
    insert into matches (p1, p2, p1_joined, p2_joined, kind, mode) values (c.from_id, me, true, true, 'challenge', c.mode)
      returning id into mid;
    update challenges set status = 'accepted', match_id = mid where id = cid;
  else
    aids := case when fpid is null then array[c.from_id] else _party_ids(fpid) end;
    bids := case when pid is null then array[me] else _party_ids(pid) end;
    insert into team_matches (host, a_ids, b_ids, joined, kind, mode) values (c.from_id, aids, bids, aids || bids, 'challenge', c.mode)
      returning id into mid;
    update parties set state = 'game', match_id = mid where id in (pid, fpid);
    update challenges set status = 'accepted', team_mid = mid where id = cid;
  end if;
  delete from match_queue where user_id in (me, c.from_id) or party_id in (pid, fpid);
  update challenges set status = 'cancelled' where status = 'pending' and id <> cid and (from_id in (me, c.from_id) or to_id in (me, c.from_id));
  return mid;
end $$;

-- Chat: party chat ('party-<party id>') and party game chat (the team match id)
create or replace function public._my_party() returns uuid language sql stable security definer set search_path = public as $$
  select party_id from party_members where user_id = auth.uid()
$$;
revoke execute on function public._my_party() from public, anon;
grant execute on function public._my_party() to authenticated;
drop policy if exists "players read their chats" on public.chat_messages;
create policy "players read their chats" on public.chat_messages
  for select to authenticated using (
    channel = 'global'
    or exists (select 1 from public.matches m where m.id::text = channel and auth.uid() in (m.p1, m.p2))
    or exists (select 1 from public.team_matches t where t.id::text = channel and (auth.uid() = any(t.a_ids) or auth.uid() = any(t.b_ids)))
    or channel = 'party-' || coalesce(public._my_party()::text, '-'));

-- Player of the day / week / month: party games count too (each player's own team score; leaving early = a loss)
create or replace function public._potp_top(t0 timestamptz, t1 timestamptz, need int) returns json
language sql stable security definer set search_path = public as $$
  with g as (
    select p1 as uid, (winner = p1)::int as w, (winner is not null and winner <> p1)::int as l, (winner is null)::int as t,
           p1_score as pts, p1_score - p2_score as diff
      from matches where status = 'finished' and finished_at >= t0 and finished_at < t1
    union all
    select p2, (winner = p2)::int, (winner is not null and winner <> p2)::int, (winner is null)::int,
           p2_score, p2_score - p1_score
      from matches where status = 'finished' and finished_at >= t0 and finished_at < t1
    union all
    select user_id, (result = 'win')::int, (result = 'loss')::int, (result = 'tie')::int,
           coalesce(my_score, 0), coalesce(my_score, 0) - coalesce(ai_score, 0)
      from ai_games where level = 'hard' and stage is null and status = 'finished' and result in ('win', 'loss', 'tie')
       and finished_at >= t0 and finished_at < t1
    union all
    select x.uid, (m.win_side = x.side and not (x.uid = any(m.quit_ids)))::int,
           ((x.uid = any(m.quit_ids)) or (m.win_side is not null and m.win_side <> x.side))::int,
           (m.win_side is null and not (x.uid = any(m.quit_ids)))::int,
           case when x.side = 'A' then m.a_score else m.b_score end,
           case when x.side = 'A' then m.a_score - m.b_score else m.b_score - m.a_score end
      from team_matches m
      cross join lateral (select unnest(m.a_ids) as uid, 'A' as side union all select unnest(m.b_ids), 'B') x
     where m.status = 'finished' and m.finished_at >= t0 and m.finished_at < t1 and m.results <> '{}'
  ), s as (
    select uid, count(*)::int as games, sum(w)::int as w, sum(l)::int as l, sum(t)::int as t, sum(pts)::int as pts, sum(diff)::int as diff,
           (30 * sum(w) + 10 * sum(t) - 10 * sum(l) + sum(pts) + sum(diff))::int as score
      from g group by uid having count(*) >= need
  )
  select json_build_object('id', p.id, 'name', p.display_name, 'username', p.username, 'color', p.jersey_color,
           'games', s.games, 'w', s.w, 'l', s.l, 't', s.t, 'pts', s.pts, 'diff', s.diff, 'score', s.score)
    from s join profiles p on p.id = s.uid
   where not _is_banned(p.id)
   order by s.score desc, s.w desc, s.diff desc, p.created_at asc
   limit 1
$$;
revoke execute on function public._potp_top(timestamptz, timestamptz, int) from public, anon, authenticated;

revoke execute on function public.party_state() from public, anon;
revoke execute on function public.party_invite(uuid) from public, anon;
revoke execute on function public.party_respond(uuid, boolean) from public, anon;
revoke execute on function public.party_leave() from public, anon;
revoke execute on function public.party_kick(uuid) from public, anon;
revoke execute on function public.party_promote(uuid) from public, anon;
revoke execute on function public.party_set_mode(text) from public, anon;
revoke execute on function public.party_ready(boolean) from public, anon;
revoke execute on function public.lobby_cancel() from public, anon;
revoke execute on function public.lobby_find(text) from public, anon;
revoke execute on function public.lobby_bots(text, text) from public, anon;
revoke execute on function public.team_heartbeat(uuid, int, int) from public, anon;
revoke execute on function public.finish_team_match(uuid, int, int) from public, anon;
revoke execute on function public.concede_team_match(uuid) from public, anon;
revoke execute on function public.claim_team_forfeit(uuid) from public, anon;
grant execute on function public.party_state() to authenticated;
grant execute on function public.party_invite(uuid) to authenticated;
grant execute on function public.party_respond(uuid, boolean) to authenticated;
grant execute on function public.party_leave() to authenticated;
grant execute on function public.party_kick(uuid) to authenticated;
grant execute on function public.party_promote(uuid) to authenticated;
grant execute on function public.party_set_mode(text) to authenticated;
grant execute on function public.party_ready(boolean) to authenticated;
grant execute on function public.lobby_cancel() to authenticated;
grant execute on function public.lobby_find(text) to authenticated;
grant execute on function public.lobby_bots(text, text) to authenticated;
grant execute on function public.team_heartbeat(uuid, int, int) to authenticated;
grant execute on function public.finish_team_match(uuid, int, int) to authenticated;
grant execute on function public.concede_team_match(uuid) to authenticated;
grant execute on function public.claim_team_forfeit(uuid) to authenticated;

-- ============================================================================
-- APPEAR OFFLINE: hidden from the online list (the client doesn't show up in presence)
-- and nobody can send you party invites or VS duels. You can still invite and VS others.
-- ============================================================================
create or replace function public.set_appear_offline(v boolean) returns boolean language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  update profiles set appear_offline = coalesce(v, false) where id = auth.uid();
  -- invites waiting for you go away
  if coalesce(v, false) then
    update party_invites set status = 'cancelled' where to_id = auth.uid() and status = 'pending';
    update challenges set status = 'cancelled' where to_id = auth.uid() and status = 'pending';
  end if;
  return coalesce(v, false);
end $$;
revoke execute on function public.set_appear_offline(boolean) from public, anon;
grant execute on function public.set_appear_offline(boolean) to authenticated;
