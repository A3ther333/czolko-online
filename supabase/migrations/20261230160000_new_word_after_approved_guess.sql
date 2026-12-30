-- Po zatwierdzeniu poprawnej odpowiedzi następny zgadujący dostaje nowe, losowe hasło.
begin;

create or replace function public._complete_round_decision(p_decision_id uuid, p_result text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  d public.round_decisions%rowtype;
  v_next_player uuid;
  v_old_word text;
  v_new_word text;
begin
  select * into d
    from public.round_decisions
   where id = p_decision_id
   for update;

  if not found or d.status <> 'pending' then
    return;
  end if;

  update public.round_decisions
     set status = p_result,
         resolved_at = now()
   where id = p_decision_id;

  if p_result <> 'approved' then
    return;
  end if;

  if d.kind = 'correct' then
    update public.players
       set score = score + 1
     where id = d.guesser_player_id
       and room_id = d.room_id;

    select p.id into v_next_player
      from public.players p
      join public.players current_p on current_p.id = d.guesser_player_id
     where p.room_id = d.room_id
       and (p.joined_at, p.id) > (current_p.joined_at, current_p.id)
     order by p.joined_at, p.id
     limit 1;

    if v_next_player is null then
      select id into v_next_player
        from public.players
       where room_id = d.room_id
       order by joined_at, id
       limit 1;
    end if;

    -- Zapamiętaj poprzednie hasło następnego gracza, aby go nie wylosować ponownie.
    select word into v_old_word
      from public.player_words
     where room_id = d.room_id
       and player_id = v_next_player;

    delete from public.player_words
     where room_id = d.room_id
       and player_id = v_next_player;

    select w.word into v_new_word
      from public.words w
     where w.room_id = d.room_id
       and (v_old_word is null or w.word <> v_old_word)
       and not exists (
         select 1
           from public.player_words pw
          where pw.room_id = d.room_id
            and pw.word = w.word
       )
     order by random()
     limit 1;

    if v_new_word is null then
      raise exception 'Brakuje nowych, różnych haseł. Dodaj więcej haseł do puli.';
    end if;

    insert into public.player_words(room_id, player_id, word)
    values (d.room_id, v_next_player, v_new_word);

    update public.rooms
       set current_player_id = v_next_player,
           current_word = null
     where id = d.room_id;
  end if;
end;
$$;

revoke all on function public._complete_round_decision(uuid,text) from public, anon, authenticated;

commit;
