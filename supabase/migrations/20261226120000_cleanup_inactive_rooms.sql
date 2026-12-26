-- Automatically remove inactive Czółko rooms after 6 hours.
-- Activity is recorded whenever a room or one of its game records changes.

alter table public.rooms
  add column if not exists last_activity_at timestamptz not null default now();

-- Use the original creation time for rooms that existed before this migration.
update public.rooms
set last_activity_at = coalesce(created_at, now());

create or replace function public.touch_czolko_room_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  target_room_id uuid;
begin
  -- Cleanup deletes child rows; those deletions must not make an old room look active.
  if current_setting('app.czolko_cleanup', true) = 'on' then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;

  if tg_table_name = 'rooms' then
    new.last_activity_at := now();
    return new;
  end if;

  if tg_op = 'DELETE' then
    target_room_id := old.room_id;
  else
    target_room_id := new.room_id;
  end if;

  update public.rooms
  set last_activity_at = now()
  where id = target_room_id;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists czolko_rooms_touch_activity on public.rooms;
create trigger czolko_rooms_touch_activity
before update on public.rooms
for each row execute function public.touch_czolko_room_activity();

drop trigger if exists czolko_players_touch_activity on public.players;
create trigger czolko_players_touch_activity
after insert or update or delete on public.players
for each row execute function public.touch_czolko_room_activity();

drop trigger if exists czolko_words_touch_activity on public.words;
create trigger czolko_words_touch_activity
after insert or update or delete on public.words
for each row execute function public.touch_czolko_room_activity();

drop trigger if exists czolko_round_decisions_touch_activity on public.round_decisions;
create trigger czolko_round_decisions_touch_activity
after insert or update or delete on public.round_decisions
for each row execute function public.touch_czolko_room_activity();

drop trigger if exists czolko_decision_votes_touch_activity on public.decision_votes;
create trigger czolko_decision_votes_touch_activity
after insert or update or delete on public.decision_votes
for each row execute function public.touch_czolko_room_activity();

create or replace function public.cleanup_inactive_czolko_rooms()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  deleted_rooms integer;
begin
  perform set_config('app.czolko_cleanup', 'on', true);

  -- Delete dependent records explicitly so cleanup does not rely on FK cascade settings.
  delete from public.decision_votes
  where room_id in (
    select id from public.rooms
    where last_activity_at < now() - interval '6 hours'
  );

  delete from public.round_decisions
  where room_id in (
    select id from public.rooms
    where last_activity_at < now() - interval '6 hours'
  );

  delete from public.words
  where room_id in (
    select id from public.rooms
    where last_activity_at < now() - interval '6 hours'
  );

  delete from public.players
  where room_id in (
    select id from public.rooms
    where last_activity_at < now() - interval '6 hours'
  );

  delete from public.rooms
  where last_activity_at < now() - interval '6 hours';

  get diagnostics deleted_rooms = row_count;
  return deleted_rooms;
end;
$$;

-- Supabase supports pg_cron. Run cleanup every 15 minutes; the age threshold is 6 hours.
create extension if not exists pg_cron;

select cron.unschedule(jobid)
from cron.job
where jobname = 'cleanup-inactive-czolko-rooms';

select cron.schedule(
  'cleanup-inactive-czolko-rooms',
  '*/15 * * * *',
  'select public.cleanup_inactive_czolko_rooms();'
);
