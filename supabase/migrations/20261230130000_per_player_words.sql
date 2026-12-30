-- Osobne, niezmienne hasło dla każdego gracza.
-- Gracz nie może odczytać własnego hasła przez Supabase API.
begin;

create table if not exists public.player_words (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  player_id uuid not null references public.players(id) on delete cascade,
  word text not null,
  created_at timestamptz not null default now(),
  unique(room_id, player_id),
  unique(room_id, word)
);

alter table public.player_words enable row level security;
drop policy if exists "other players can see assigned words" on public.player_words;
create policy "other players can see assigned words"
on public.player_words for select to authenticated
using (
  exists (
    select 1 from public.players me
    where me.room_id = player_words.room_id
      and me.auth_user_id = auth.uid()
      and me.id <> player_words.player_id
  )
);
revoke all on public.player_words from anon, authenticated;
grant select on public.player_words to authenticated;

-- Przy dołączeniu w trakcie gry przydzielamy nowemu graczowi jego własne hasło.
create or replace function public.assign_word_to_joining_player()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_started boolean;
  v_word text;
begin
  perform 1 from public.rooms where id = new.room_id for update;
  select current_player_id is not null into v_started
    from public.rooms where id = new.room_id;

  if coalesce(v_started, false) then
    select w.word into v_word
      from public.words w
     where w.room_id = new.room_id
       and not exists (
         select 1 from public.player_words pw
         where pw.room_id = new.room_id and pw.word = w.word
       )
     order by random() limit 1;

    if v_word is null then
      raise exception 'Brakuje różnych haseł dla wszystkich graczy. Dodaj więcej haseł do puli.';
    end if;

    insert into public.player_words(room_id, player_id, word)
    values (new.room_id, new.id, v_word);
  end if;
  return new;
end;
$$;

drop trigger if exists assign_word_after_player_join on public.players;
create trigger assign_word_after_player_join
after insert on public.players
for each row execute function public.assign_word_to_joining_player();

-- Rozpoczęcie gry losuje osobne, różne hasło dla każdego uczestnika.
create or replace function public.start_room(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_player uuid;
  v_word text;
  v_categories text[];
  p record;
begin
  perform 1 from public.rooms where id = p_room_id and host_auth_id = auth.uid() for update;
  if not found then raise exception 'Tylko twórca lobby może rozpocząć grę.'; end if;

  select id into v_player from public.players
   where room_id = p_room_id and auth_user_id = auth.uid();
  if v_player is null then raise exception 'Nie jesteś graczem w tym pokoju.'; end if;

  select enabled_categories into v_categories from public.rooms where id = p_room_id;
  delete from public.player_words where room_id = p_room_id;

  for p in
    select id from public.players where room_id = p_room_id order by joined_at, id
  loop
    select w.word into v_word
      from public.words w
     where w.room_id = p_room_id
       and (v_categories is null or w.category = any(v_categories))
       and not exists (
         select 1 from public.player_words pw
         where pw.room_id = p_room_id and pw.word = w.word
       )
     order by random() limit 1;

    if v_word is null then
      select w.word into v_word
        from public.words w
       where w.room_id = p_room_id
         and not exists (
           select 1 from public.player_words pw
           where pw.room_id = p_room_id and pw.word = w.word
         )
       order by random() limit 1;
    end if;

    if v_word is null then
      raise exception 'W puli jest za mało różnych haseł dla liczby graczy.';
    end if;

    insert into public.player_words(room_id, player_id, word)
    values (p_room_id, p.id, v_word);
    v_word := null;
  end loop;

  update public.rooms
     set current_player_id = v_player,
         current_word = null
   where id = p_room_id;
end;
$$;

-- Przycisk „Następna osoba” działa od razu i nie wymaga głosowania.
-- Może go nacisnąć wyłącznie osoba, której aktualnie przypada kolejka.
create or replace function public.host_next_turn(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_current uuid;
  v_next uuid;
begin
  select current_player_id into v_current
    from public.rooms
   where id = p_room_id
     and current_player_id in (
       select id from public.players
       where room_id = p_room_id and auth_user_id = auth.uid()
     )
   for update;

  if v_current is null then
    raise exception 'Tylko aktualnie zgadujący gracz może przejść dalej.';
  end if;

  if exists (
    select 1 from public.round_decisions
    where room_id = p_room_id and status = 'pending'
  ) then
    raise exception 'Najpierw zakończ głosowanie.';
  end if;

  select p.id into v_next
    from public.players p
    join public.players current_p on current_p.id = v_current
   where p.room_id = p_room_id
     and (p.joined_at, p.id) > (current_p.joined_at, current_p.id)
   order by p.joined_at, p.id limit 1;

  if v_next is null then
    select id into v_next from public.players
     where room_id = p_room_id order by joined_at, id limit 1;
  end if;

  update public.rooms
     set current_player_id = v_next,
         current_word = null
   where id = p_room_id;
end;
$$;

-- Po zaakceptowanym „Zgadłem” punkt dostaje gracz z własnym hasłem,
-- a kolejka przechodzi dalej; przypisane hasła nie są losowane ponownie.
create or replace function public._complete_round_decision(p_decision_id uuid, p_result text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  d public.round_decisions%rowtype;
  v_next_player uuid;
begin
  select * into d from public.round_decisions where id = p_decision_id for update;
  if not found or d.status <> 'pending' then return; end if;

  update public.round_decisions
     set status = p_result, resolved_at = now()
   where id = p_decision_id;

  if p_result <> 'approved' then return; end if;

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

    update public.rooms
       set current_player_id = v_next_player,
           current_word = null
     where id = d.room_id;
  end if;
end;
$$;

revoke all on function public.assign_word_to_joining_player() from public, anon, authenticated;
revoke all on function public.start_room(uuid) from public, anon;
revoke all on function public.host_next_turn(uuid) from public, anon;
revoke all on function public._complete_round_decision(uuid,text) from public, anon, authenticated;
grant execute on function public.start_room(uuid) to authenticated;
grant execute on function public.host_next_turn(uuid) to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'player_words'
  ) then
    alter publication supabase_realtime add table public.player_words;
  end if;
end $$;

-- Nie udostępniaj treści wspólnej puli przez API, bo mogłaby zdradzić
-- hasło przypisane aktualnie zalogowanemu graczowi.
revoke all on public.words from anon, authenticated;
grant select (id, category, created_at), insert on public.words to authenticated;

commit;
