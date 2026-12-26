-- Czółko Online: bezpieczne głosowanie i atomowe przejścia rund.
-- Uruchom jednorazowo w Supabase -> SQL Editor -> New query.
begin;

alter table public.rooms add column if not exists host_auth_id uuid;
alter table public.players add column if not exists auth_user_id uuid;
alter table public.players alter column id set default gen_random_uuid();
alter table public.words add column if not exists category text not null default 'Losowe';

create unique index if not exists players_room_auth_user_uidx
  on public.players(room_id, auth_user_id) where auth_user_id is not null;

create table if not exists public.round_decisions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  kind text not null check (kind in ('correct','skip')),
  category text not null default 'Wszystkie',
  guesser_player_id uuid not null,
  eligible_count integer not null check (eligible_count >= 0),
  required_yes integer not null check (required_yes >= 0),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create unique index if not exists one_pending_decision_per_room
  on public.round_decisions(room_id) where status = 'pending';

create table if not exists public.decision_votes (
  id uuid primary key default gen_random_uuid(),
  decision_id uuid not null references public.round_decisions(id) on delete cascade,
  room_id uuid not null references public.rooms(id) on delete cascade,
  voter_player_id uuid not null references public.players(id) on delete cascade,
  vote_yes boolean not null,
  created_at timestamptz not null default now(),
  unique(decision_id, voter_player_id)
);

alter table public.rooms enable row level security;
alter table public.players enable row level security;
alter table public.words enable row level security;
alter table public.round_decisions enable row level security;
alter table public.decision_votes enable row level security;

revoke all on public.rooms, public.players, public.words, public.round_decisions, public.decision_votes from anon, authenticated;

drop policy if exists "rooms anon access" on public.rooms;
drop policy if exists "players anon access" on public.players;
drop policy if exists "words anon access" on public.words;
drop policy if exists "rooms authenticated read" on public.rooms;
drop policy if exists "rooms authenticated create" on public.rooms;
drop policy if exists "players room read" on public.players;
drop policy if exists "players self insert" on public.players;
drop policy if exists "players self delete" on public.players;
drop policy if exists "words room read" on public.words;
drop policy if exists "words player insert" on public.words;
drop policy if exists "decisions room read" on public.round_decisions;
drop policy if exists "votes room read" on public.decision_votes;

create policy "rooms authenticated read" on public.rooms
  for select to authenticated using (true);
create policy "rooms authenticated create" on public.rooms
  for insert to authenticated with check (host_auth_id = auth.uid());

create policy "players room read" on public.players
  for select to authenticated using (true);
create policy "players self insert" on public.players
  for insert to authenticated with check (auth_user_id = auth.uid());
create policy "players self delete" on public.players
  for delete to authenticated using (auth_user_id = auth.uid());

create policy "words room read" on public.words
  for select to authenticated using (true);
create policy "words player insert" on public.words
  for insert to authenticated
  with check (exists (select 1 from public.players me
                      where me.id = words.added_by and me.room_id = words.room_id
                        and me.auth_user_id = auth.uid()));

create policy "decisions room read" on public.round_decisions
  for select to authenticated using (true);
create policy "votes room read" on public.decision_votes
  for select to authenticated using (true);

revoke all on public.rooms, public.players, public.words, public.round_decisions, public.decision_votes from anon;
grant select, insert on public.rooms to authenticated;
grant select, insert, delete on public.players to authenticated;
grant select, insert on public.words to authenticated;
grant select on public.round_decisions, public.decision_votes to authenticated;

create or replace function public._complete_round_decision(p_decision_id uuid, p_result text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  d public.round_decisions%rowtype;
  v_current_word text;
  v_next_player uuid;
  v_new_word text;
begin
  select * into d from public.round_decisions where id = p_decision_id for update;
  if not found or d.status <> 'pending' then return; end if;

  update public.round_decisions
     set status = p_result, resolved_at = now()
   where id = p_decision_id;

  if p_result <> 'approved' then return; end if;

  select current_word into v_current_word from public.rooms where id = d.room_id for update;

  if d.kind = 'correct' then
    update public.players set score = score + 1
     where id = d.guesser_player_id and room_id = d.room_id;

    select p.id into v_next_player
      from public.players p
      join public.players current_p on current_p.id = d.guesser_player_id
     where p.room_id = d.room_id
       and (p.joined_at, p.id) > (current_p.joined_at, current_p.id)
     order by p.joined_at, p.id limit 1;
    if v_next_player is null then
      select id into v_next_player from public.players
       where room_id = d.room_id order by joined_at, id limit 1;
    end if;
  else
    v_next_player := d.guesser_player_id;
  end if;

  select word into v_new_word
    from public.words
   where room_id = d.room_id
     and (d.category = 'Wszystkie' or category = d.category)
     and word is distinct from v_current_word
   order by random() limit 1;

  if v_new_word is null then
    select word into v_new_word
      from public.words
     where room_id = d.room_id
       and (d.category = 'Wszystkie' or category = d.category)
     order by random() limit 1;
  end if;

  update public.rooms
     set current_player_id = v_next_player,
         current_word = v_new_word
   where id = d.room_id;
end;
$$;

create or replace function public.start_room(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_player uuid;
  v_word text;
begin
  select id into v_player from public.players
   where room_id = p_room_id and auth_user_id = auth.uid();
  if v_player is null then raise exception 'Nie jesteś graczem w tym pokoju.'; end if;
  if not exists (select 1 from public.rooms where id = p_room_id and host_auth_id = auth.uid()) then
    raise exception 'Tylko host może rozpocząć grę.';
  end if;
  select word into v_word from public.words where room_id = p_room_id order by random() limit 1;
  update public.rooms set current_player_id = v_player, current_word = v_word where id = p_room_id;
end;
$$;

create or replace function public.create_round_decision(p_room_id uuid, p_kind text, p_category text default 'Wszystkie')
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_player uuid;
  v_eligible integer;
  v_decision public.round_decisions%rowtype;
begin
  if p_kind not in ('correct','skip') then raise exception 'Nieprawidłowy typ głosowania.'; end if;
  perform 1 from public.rooms where id = p_room_id for update;
  if not found then raise exception 'Nie znaleziono pokoju.'; end if;

  select id into v_player from public.players
   where room_id = p_room_id and auth_user_id = auth.uid();
  if v_player is null then raise exception 'Nie jesteś graczem w tym pokoju.'; end if;
  if not exists (select 1 from public.rooms where id = p_room_id and current_player_id = v_player) then
    raise exception 'Tylko osoba zgadująca może rozpocząć głosowanie.';
  end if;

  select count(*) into v_eligible from public.players
   where room_id = p_room_id and auth_user_id is not null and id <> v_player;
  if v_eligible < 1 then raise exception 'Do głosowania potrzebny jest przynajmniej jeden inny gracz.'; end if;

  insert into public.round_decisions(room_id,kind,category,guesser_player_id,eligible_count,required_yes)
  values (p_room_id,p_kind,coalesce(nullif(p_category,''),'Wszystkie'),v_player,v_eligible,ceil(v_eligible::numeric/2)::integer)
  returning * into v_decision;
  return to_jsonb(v_decision);
end;
$$;

create or replace function public.cast_round_vote(p_decision_id uuid, p_vote_yes boolean)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_room_id uuid;
  d public.round_decisions%rowtype;
  v_player uuid;
  v_eligible integer;
  v_yes integer;
  v_total integer;
  v_required integer;
begin
  select room_id into v_room_id from public.round_decisions where id = p_decision_id;
  if v_room_id is null then raise exception 'Nie znaleziono głosowania.'; end if;
  perform 1 from public.rooms where id = v_room_id for update;
  select * into d from public.round_decisions where id = p_decision_id for update;
  if d.status <> 'pending' then raise exception 'To głosowanie jest już zakończone.'; end if;

  select id into v_player from public.players
   where room_id = v_room_id and auth_user_id = auth.uid();
  if v_player is null then raise exception 'Nie jesteś graczem w tym pokoju.'; end if;
  if v_player = d.guesser_player_id then raise exception 'Osoba zgadująca nie może głosować.'; end if;

  insert into public.decision_votes(decision_id,room_id,voter_player_id,vote_yes)
  values (p_decision_id,v_room_id,v_player,p_vote_yes);

  select count(*) filter (where vote_yes), count(*) into v_yes,v_total
    from public.decision_votes where decision_id = p_decision_id;
  select count(*) into v_eligible from public.players
   where room_id = v_room_id and auth_user_id is not null and id <> d.guesser_player_id;
  v_required := ceil(v_eligible::numeric/2)::integer;

  update public.round_decisions
     set eligible_count = v_eligible, required_yes = v_required
   where id = p_decision_id;

  if v_eligible > 0 and v_yes >= v_required then
    perform public._complete_round_decision(p_decision_id,'approved');
  elsif v_eligible = 0 or v_yes + greatest(v_eligible-v_total,0) < v_required then
    perform public._complete_round_decision(p_decision_id,'rejected');
  end if;

  select * into d from public.round_decisions where id = p_decision_id;
  return jsonb_build_object('status',d.status,'yes_count',v_yes,'eligible_count',v_eligible,'required_yes',v_required);
end;
$$;

create or replace function public.host_next_turn(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_current uuid;
  v_next uuid;
  v_word text;
begin
  perform 1 from public.rooms where id = p_room_id and host_auth_id = auth.uid() for update;
  if not found then raise exception 'Tylko host może zmienić kolejkę.'; end if;
  if exists(select 1 from public.round_decisions where room_id=p_room_id and status='pending') then
    raise exception 'Najpierw zakończ głosowanie.';
  end if;
  select current_player_id into v_current from public.rooms where id = p_room_id;
  select p.id into v_next
    from public.players p
    join public.players current_p on current_p.id = v_current
   where p.room_id = p_room_id
     and (p.joined_at,p.id) > (current_p.joined_at,current_p.id)
   order by p.joined_at,p.id limit 1;
  if v_next is null then
    select id into v_next from public.players where room_id = p_room_id order by joined_at,id limit 1;
  end if;
  select word into v_word from public.words where room_id = p_room_id order by random() limit 1;
  update public.rooms set current_player_id = v_next,current_word = v_word where id = p_room_id;
  update public.round_decisions set status='rejected',resolved_at=now()
   where room_id=p_room_id and status='pending';
end;
$$;

create or replace function public.leave_room()
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_player uuid;
  v_room_id uuid;
  d public.round_decisions%rowtype;
  v_eligible integer;
  v_yes integer;
  v_total integer;
  v_required integer;
  v_next uuid;
  v_next_auth uuid;
  v_word text;
  v_has_decision boolean := false;
  v_was_current boolean := false;
begin
  select room_id into v_room_id
    from public.players
   where auth_user_id = auth.uid()
   order by joined_at desc limit 1;
  if v_room_id is null then return; end if;

  perform 1 from public.rooms where id=v_room_id for update;
  select id into v_player from public.players
   where room_id=v_room_id and auth_user_id=auth.uid()
   order by joined_at desc limit 1 for update;
  if v_player is null then return; end if;
  select current_player_id = v_player into v_was_current
    from public.rooms where id=v_room_id;

  select * into d from public.round_decisions
   where room_id=v_room_id and status='pending' for update;
  v_has_decision := found;

  delete from public.players where id=v_player;

  if v_has_decision then
    if d.guesser_player_id = v_player then
      update public.round_decisions
         set status='rejected',resolved_at=now()
       where id=d.id;
      v_was_current := true;
    else
      select count(*) into v_eligible from public.players
       where room_id=v_room_id and auth_user_id is not null
         and id<>d.guesser_player_id;
      select count(*) filter(where vote_yes),count(*) into v_yes,v_total
        from public.decision_votes where decision_id=d.id;
      v_required := ceil(v_eligible::numeric/2)::integer;
      update public.round_decisions
         set eligible_count=v_eligible,required_yes=v_required
       where id=d.id;
      if v_eligible=0 then
        perform public._complete_round_decision(d.id,'rejected');
      elsif v_yes>=v_required then
        perform public._complete_round_decision(d.id,'approved');
      elsif v_yes+greatest(v_eligible-v_total,0)<v_required then
        perform public._complete_round_decision(d.id,'rejected');
      end if;
    end if;
  end if;

  if v_was_current then
    select id into v_next from public.players
     where room_id=v_room_id order by joined_at,id limit 1;
    select word into v_word from public.words
     where room_id=v_room_id order by random() limit 1;
    update public.rooms
       set current_player_id=v_next,current_word=v_word
     where id=v_room_id;
  end if;

  if exists(select 1 from public.rooms where id=v_room_id and host_auth_id=auth.uid()) then
    select id,auth_user_id into v_next,v_next_auth
      from public.players
     where room_id=v_room_id order by joined_at,id limit 1;
    if v_next is not null then
      update public.rooms set host_id=v_next,host_auth_id=v_next_auth
       where id=v_room_id;
    else
      update public.rooms set host_auth_id=null where id=v_room_id;
    end if;
  end if;

  if not exists(select 1 from public.players where room_id=v_room_id) then
    update public.rooms
       set current_player_id=null,current_word=null,host_auth_id=null
     where id=v_room_id;
  end if;
end;
$$;

revoke all on function public._complete_round_decision(uuid,text) from public,anon,authenticated;
revoke all on function public.start_room(uuid) from public,anon;
revoke all on function public.create_round_decision(uuid,text,text) from public,anon;
revoke all on function public.cast_round_vote(uuid,boolean) from public,anon;
revoke all on function public.host_next_turn(uuid) from public,anon;
revoke all on function public.leave_room() from public,anon;
grant execute on function public.start_room(uuid) to authenticated;
grant execute on function public.create_round_decision(uuid,text,text) to authenticated;
grant execute on function public.cast_round_vote(uuid,boolean) to authenticated;
grant execute on function public.host_next_turn(uuid) to authenticated;
grant execute on function public.leave_room() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['rooms','players','words','round_decisions','decision_votes'] loop
    if not exists (
      select 1 from pg_publication_tables
       where pubname='supabase_realtime' and schemaname='public' and tablename=t
    ) then
      execute format('alter publication supabase_realtime add table public.%I',t);
    end if;
  end loop;
end $$;

commit;
