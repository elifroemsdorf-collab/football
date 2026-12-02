-- ============================================================
-- Gridiron Rank — database setup
-- Paste this whole file into Supabase → SQL Editor → New query → Run.
-- Safe to run more than once.
-- ============================================================

-- ---------- Profiles (one per player) ----------
create table if not exists public.profiles (
  id            uuid primary key references auth.users on delete cascade,
  username      text unique not null,
  display_name  text not null check (char_length(display_name) between 1 and 16),
  rank          numeric not null default 1 check (rank > 0),
  jersey_color  text not null default 'blue'
                check (jersey_color in ('red','orange','yellow','green','blue','indigo','violet','black','white')),
  is_admin      boolean not null default false,
  wins          int not null default 0,
  losses        int not null default 0,
  created_at    timestamptz not null default now()
);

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
grant update (display_name, jersey_color) on public.profiles to authenticated;

-- Create a profile automatically when someone signs up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare uname text := left(coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)), 16);
begin
  insert into public.profiles (id, username, display_name)
  values (new.id, uname, uname)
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
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists "admin reads suggestions" on public.suggestions;
create policy "admin reads suggestions" on public.suggestions
  for select to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and is_admin));

drop policy if exists "admin deletes suggestions" on public.suggestions;
create policy "admin deletes suggestions" on public.suggestions
  for delete to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and is_admin));

revoke all on public.suggestions from anon, authenticated;
grant select, insert, delete on public.suggestions to authenticated;
grant usage on sequence public.suggestions_id_seq to authenticated;

-- ---------- Matchmaking queue and matches ----------
create table if not exists public.match_queue (
  user_id    uuid primary key references public.profiles(id) on delete cascade,
  joined_at  timestamptz not null default now(),
  last_seen  timestamptz not null default now()
);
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
  p1_seen      timestamptz not null default now(),
  p2_seen      timestamptz not null default now(),
  created_at   timestamptz not null default now(),
  finished_at  timestamptz
);
alter table public.matches enable row level security;

drop policy if exists "players see their matches" on public.matches;
create policy "players see their matches" on public.matches
  for select to authenticated using (auth.uid() in (p1, p2));

revoke all on public.matches from anon, authenticated;
grant select on public.matches to authenticated;

-- ---------- Rank transfer ----------
-- Winner takes 10% of the loser's rank, +5% per 7 points of margin, max 40%.
create or replace function public._settle(mid uuid, win uuid, lose uuid, margin int)
returns numeric language plpgsql security definer set search_path = public as $$
declare pct numeric; lrank numeric; amt numeric;
begin
  pct := least(0.10 + 0.05 * floor(greatest(margin, 0) / 7.0), 0.40);
  select rank into lrank from profiles where id = lose for update;
  amt := round(lrank * pct, 4);
  update profiles set rank = rank - amt, losses = losses + 1 where id = lose;
  update profiles set rank = rank + amt, wins = wins + 1 where id = win;
  update matches set status = 'finished', winner = win, rank_moved = amt, finished_at = now() where id = mid;
  return amt;
end $$;
revoke execute on function public._settle(uuid, uuid, uuid, int) from public, anon, authenticated;

create or replace function public._result(mid uuid)
returns json language sql security definer set search_path = public as $$
  select json_build_object(
    'winner', m.winner, 'amount', coalesce(m.rank_moved, 0),
    'p1', m.p1, 'p2', m.p2, 'p1_score', m.p1_score, 'p2_score', m.p2_score,
    'p1_rank', (select rank from profiles where id = m.p1),
    'p2_rank', (select rank from profiles where id = m.p2))
  from matches m where m.id = mid;
$$;
revoke execute on function public._result(uuid) from public, anon, authenticated;

-- Called repeatedly while a player waits in the queue. Returns a match id once paired.
create or replace function public.find_match()
returns uuid language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); other uuid; mid uuid;
begin
  if me is null then raise exception 'not signed in'; end if;
  perform pg_advisory_xact_lock(424242);

  -- Did someone already pair with me?
  select id into mid from matches
   where status = 'active' and created_at > now() - interval '60 seconds'
     and ((p1 = me and not p1_joined) or (p2 = me and not p2_joined))
   order by created_at desc limit 1;
  if mid is not null then
    update matches set p1_joined = true where id = mid and p1 = me;
    update matches set p2_joined = true where id = mid and p2 = me;
    delete from match_queue where user_id = me;
    return mid;
  end if;

  delete from match_queue where last_seen < now() - interval '10 seconds';
  insert into match_queue (user_id) values (me)
    on conflict (user_id) do update set last_seen = now();

  select user_id into other from match_queue
   where user_id <> me order by joined_at limit 1;
  if other is null then return null; end if;

  -- The player who waited longest is p1: the host who calls the coin toss.
  insert into matches (p1, p2, p1_joined, p2_joined) values (other, me, false, true)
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
    if me = m.p1 then perform _settle(mid, m.p2, m.p1, m.p2_score - m.p1_score);
    else perform _settle(mid, m.p1, m.p2, m.p1_score - m.p2_score);
    end if;
  end if;
  return _result(mid);
end $$;

-- The opponent disappeared (no heartbeat for 20+ seconds): claim the win.
create or replace function public.claim_forfeit(mid uuid)
returns json language plpgsql security definer set search_path = public as $$
declare m matches; me uuid := auth.uid(); opp_seen timestamptz;
begin
  select * into m from matches where id = mid for update;
  if m.id is null or me not in (m.p1, m.p2) then raise exception 'not allowed'; end if;
  if m.status = 'active' then
    opp_seen := case when me = m.p1 then m.p2_seen else m.p1_seen end;
    if opp_seen > now() - interval '20 seconds' then raise exception 'opponent still connected'; end if;
    if me = m.p1 then perform _settle(mid, m.p1, m.p2, m.p1_score - m.p2_score);
    else perform _settle(mid, m.p2, m.p1, m.p2_score - m.p1_score);
    end if;
  end if;
  return _result(mid);
end $$;

revoke execute on function public.find_match() from public, anon;
revoke execute on function public.leave_queue() from public, anon;
revoke execute on function public.match_heartbeat(uuid, int, int) from public, anon;
revoke execute on function public.finish_match(uuid, int, int) from public, anon;
revoke execute on function public.concede_match(uuid) from public, anon;
revoke execute on function public.claim_forfeit(uuid) from public, anon;
grant execute on function public.find_match() to authenticated;
grant execute on function public.leave_queue() to authenticated;
grant execute on function public.match_heartbeat(uuid, int, int) to authenticated;
grant execute on function public.finish_match(uuid, int, int) to authenticated;
grant execute on function public.concede_match(uuid) to authenticated;
grant execute on function public.claim_forfeit(uuid) to authenticated;

-- ============================================================
-- AFTER you sign up in the game, make yourself the admin
-- (replace yourname with your username), then run just this line:
--   update public.profiles set is_admin = true where username = 'yourname';
-- ============================================================
