-- Historia rund, ustawienia pokoju i dodatkowe zabezpieczenia głosowania.
begin;

alter table public.rooms
  add column if not exists turn_duration_seconds integer not null default 60,
  add column if not exists winning_score integer not null default 10;

alter table public.rooms drop constraint if exists rooms_turn_duration_seconds_check;
alter table public.rooms add constraint rooms_turn_duration_seconds_check
  check (turn_duration_seconds between 10 and 300);
alter table public.rooms drop constraint if exists rooms_winning_score_check;
alter table public.rooms add constraint rooms_winning_score_check
  check (winning_score between 1 and 100);

-- Ochrona bazodanowa: jeden głos danego gracza na daną rundę
-- oraz tylko jedna nierozstrzygnięta runda w pokoju.
create unique index if not exists decision_votes_one_vote_per_player
  on public.decision_votes(decision_id, voter_player_id);
create unique index if not exists round_decisions_one_pending_per_room
  on public.round_decisions(room_id) where status = 'pending';

create or replace function public.host_set_room_settings(
  p_room_id uuid,
  p_turn_duration_seconds integer,
  p_winning_score integer
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_turn_duration_seconds not between 10 and 300 then
    raise exception 'Czas tury musi wynosić od 10 do 300 sekund.';
  end if;
  if p_winning_score not between 1 and 100 then
    raise exception 'Próg punktowy musi wynosić od 1 do 100.';
  end if;
  if not exists (
    select 1 from public.rooms
    where id = p_room_id and host_auth_id = auth.uid()
  ) then
    raise exception 'Tylko twórca lobby może zmieniać ustawienia gry.';
  end if;

  update public.rooms
     set turn_duration_seconds = p_turn_duration_seconds,
         winning_score = p_winning_score
   where id = p_room_id;
end;
$$;

revoke all on function public.host_set_room_settings(uuid,integer,integer) from public, anon;
grant execute on function public.host_set_room_settings(uuid,integer,integer) to authenticated;

commit;
