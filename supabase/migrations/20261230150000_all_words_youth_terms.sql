-- Losowanie haseł ze wszystkich kategorii oraz młodzieżowe hasła w istniejącej kategorii Losowe.
begin;

insert into public.words(room_id, word, category, added_by)
select r.id, v.word, 'Losowe', host_player.id
from public.rooms r
join lateral (
  select p.id
  from public.players p
  where p.room_id = r.id and p.auth_user_id = r.host_auth_id
  order by p.joined_at, p.id
  limit 1
) host_player on true
cross join (values
 ('Sigma'), ('Rizz'), ('Aura'), ('Cringe'), ('Rel'), ('Essa'), ('Delulu'),
 ('Brainrot'), ('Skibidi'), ('NPC'), ('POV'), ('Sus'), ('Przypał'), ('Beka'),
 ('Sztos'), ('Odklejka'), ('Flex'), ('Drip'), ('Vibe'), ('Mood'), ('Ghostować'),
 ('Shipować'), ('Simp'), ('Boomer'), ('Zoomer'), ('Giga Chad'), ('Touch grass'),
 ('Yapować'), ('Yapper'), ('Lore'), ('Canon event'), ('Side quest'), ('Aura points'),
 ('W'), ('L'), ('Womp womp'), ('Cooked'), ('Based'), ('Fr'), ('Ngl'), ('Slay'),
 ('Lowkey'), ('Highkey'), ('Random'), ('Gyat'), ('Rizzler'), ('Fanum tax'),
 ('Ohio'), ('Mewing'), ('Mogować')
) as v(word)
where not exists (
  select 1 from public.words existing
  where existing.room_id = r.id and lower(existing.word) = lower(v.word)
);

create or replace function public.start_room(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_player uuid;
  v_word text;
  p record;
begin
  perform 1
    from public.rooms
   where id = p_room_id and host_auth_id = auth.uid()
   for update;
  if not found then
    raise exception 'Tylko twórca lobby może rozpocząć grę.';
  end if;

  select id into v_player
    from public.players
   where room_id = p_room_id and auth_user_id = auth.uid()
   order by joined_at, id
   limit 1;
  if v_player is null then
    raise exception 'Nie jesteś graczem w tym pokoju.';
  end if;

  delete from public.player_words where room_id = p_room_id;

  -- Każdy gracz dostaje inne hasło losowane z całej puli,
  -- bez filtrowania po aktywnych kategoriach.
  for p in
    select id
      from public.players
     where room_id = p_room_id
     order by joined_at, id
  loop
    select w.word into v_word
      from public.words w
     where w.room_id = p_room_id
       and not exists (
         select 1
           from public.player_words pw
          where pw.room_id = p_room_id and pw.word = w.word
       )
     order by random()
     limit 1;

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

grant execute on function public.start_room(uuid) to authenticated;

commit;
