-- Ranking, 60 sekund na turę i ekran zwycięzcy (10 punktów).
begin;

alter table public.rooms add column if not exists turn_started_at timestamptz;

create or replace function public.set_turn_started_at()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if new.current_player_id is distinct from old.current_player_id then
    new.turn_started_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists rooms_set_turn_started_at on public.rooms;
create trigger rooms_set_turn_started_at
before update of current_player_id on public.rooms
for each row execute function public.set_turn_started_at();

update public.rooms set turn_started_at = now()
where current_player_id is not null and turn_started_at is null;

commit;
