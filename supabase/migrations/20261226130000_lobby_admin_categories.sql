-- Lobby: role, zarządzanie graczami i kategorie przypisane do pokoju.
begin;
alter table public.players add column if not exists role text not null default 'player';
alter table public.players drop constraint if exists players_role_check;
alter table public.players add constraint players_role_check check (role in ('player','admin'));
alter table public.rooms add column if not exists enabled_categories text[] not null default array['Postacie z filmów i gier','Gry','Filmy i seriale','Zwierzęta','Jedzenie','Losowe','Osoby']::text[];

create table if not exists public.room_categories (
 id uuid primary key default gen_random_uuid(),
 room_id uuid not null references public.rooms(id) on delete cascade,
 name text not null,
 created_by uuid references public.players(id) on delete set null,
 created_at timestamptz not null default now(),
 unique(room_id,name)
);
alter table public.room_categories enable row level security;
drop policy if exists "room categories read" on public.room_categories;
create policy "room categories read" on public.room_categories for select to authenticated using (true);
revoke all on public.room_categories from anon, authenticated;
grant select on public.room_categories to authenticated;

create or replace function public.host_set_player_admin(p_room_id uuid,p_player_id uuid,p_make_admin boolean)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if not exists(select 1 from public.rooms where id=p_room_id and host_auth_id=auth.uid()) then
  raise exception 'Tylko twórca lobby może zmieniać administratorów.';
 end if;
 if not exists(select 1 from public.players where id=p_player_id and room_id=p_room_id) then
  raise exception 'Nie znaleziono gracza.';
 end if;
 update public.players set role=case when p_make_admin then 'admin' else 'player' end
 where id=p_player_id and room_id=p_room_id;
end; $$;

create or replace function public.host_kick_player(p_room_id uuid,p_player_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare v_next uuid;
begin
 if not exists(select 1 from public.rooms where id=p_room_id and host_auth_id=auth.uid()) then
  raise exception 'Tylko twórca lobby może wyrzucać graczy.';
 end if;
 if exists(select 1 from public.players where id=p_player_id and room_id=p_room_id and auth_user_id=auth.uid()) then
  raise exception 'Nie można wyrzucić samego siebie jako twórcy lobby.';
 end if;
 if not exists(select 1 from public.players where id=p_player_id and room_id=p_room_id) then
  raise exception 'Nie znaleziono gracza.';
 end if;
 delete from public.players where id=p_player_id and room_id=p_room_id;
 select id into v_next from public.players where room_id=p_room_id order by joined_at,id limit 1;
 update public.rooms set current_player_id=case when current_player_id=p_player_id then v_next else current_player_id end
 where id=p_room_id;
end; $$;

create or replace function public.host_set_room_categories(p_room_id uuid,p_categories text[])
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare v_count integer;
begin
 if not exists(select 1 from public.players where room_id=p_room_id and auth_user_id=auth.uid()
  and (role='admin' or exists(select 1 from public.rooms where id=p_room_id and host_auth_id=auth.uid()))) then
  raise exception 'Brak uprawnień do zmiany kategorii.';
 end if;
 select count(*) into v_count from unnest(p_categories) c
 where c in ('Postacie z filmów i gier','Gry','Filmy i seriale','Zwierzęta','Jedzenie','Losowe','Osoby')
    or exists(select 1 from public.room_categories rc where rc.room_id=p_room_id and rc.name=c);
 if v_count=0 then raise exception 'Wybierz przynajmniej jedną kategorię.'; end if;
 update public.rooms set enabled_categories=p_categories where id=p_room_id;
end; $$;

create or replace function public.add_room_category(p_room_id uuid,p_name text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare v_player uuid; v_name text;
begin
 select id into v_player from public.players where room_id=p_room_id and auth_user_id=auth.uid();
 if v_player is null then raise exception 'Nie jesteś graczem w tym pokoju.'; end if;
 v_name=trim(p_name);
 if length(v_name)<2 or length(v_name)>30 then raise exception 'Nazwa kategorii musi mieć 2–30 znaków.'; end if;
 insert into public.room_categories(room_id,name,created_by) values(p_room_id,v_name,v_player)
 on conflict(room_id,name) do nothing;
end; $$;


-- Start and manual next-turn selection also respect the room's active categories.
create or replace function public.start_room(p_room_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare v_player uuid; v_word text; v_categories text[];
begin
 select enabled_categories into v_categories from public.rooms where id=p_room_id;
 select id into v_player from public.players where room_id=p_room_id and auth_user_id=auth.uid();
 if v_player is null then raise exception 'Nie jesteś graczem w tym pokoju.'; end if;
 if not exists(select 1 from public.rooms where id=p_room_id and host_auth_id=auth.uid()) then
  raise exception 'Tylko host może rozpocząć grę.';
 end if;
 select word into v_word from public.words where room_id=p_room_id and category=any(v_categories) order by random() limit 1;
 if v_word is null then select word into v_word from public.words where room_id=p_room_id order by random() limit 1; end if;
 update public.rooms set current_player_id=v_player,current_word=v_word where id=p_room_id;
end; $$;

create or replace function public.host_next_turn(p_room_id uuid)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare v_current uuid; v_next uuid; v_word text; v_categories text[];
begin
 select current_player_id,enabled_categories into v_current,v_categories
 from public.rooms where id=p_room_id and host_auth_id=auth.uid() for update;
 if not found then raise exception 'Tylko twórca lobby może zmienić kolejkę.'; end if;
 if exists(select 1 from public.round_decisions where room_id=p_room_id and status='pending') then
  raise exception 'Najpierw zakończ głosowanie.';
 end if;
 select p.id into v_next from public.players p join public.players cp on cp.id=v_current
 where p.room_id=p_room_id and (p.joined_at,p.id)>(cp.joined_at,cp.id)
 order by p.joined_at,p.id limit 1;
 if v_next is null then select id into v_next from public.players where room_id=p_room_id order by joined_at,id limit 1; end if;
 select word into v_word from public.words where room_id=p_room_id and category=any(v_categories) order by random() limit 1;
 if v_word is null then select word into v_word from public.words where room_id=p_room_id order by random() limit 1; end if;
 update public.rooms set current_player_id=v_next,current_word=v_word where id=p_room_id;
 update public.round_decisions set status='rejected',resolved_at=now() where room_id=p_room_id and status='pending';
end; $$;

revoke all on function public.host_set_player_admin(uuid,uuid,boolean) from public,anon;
revoke all on function public.host_kick_player(uuid,uuid) from public,anon;
revoke all on function public.host_set_room_categories(uuid,text[]) from public,anon;
revoke all on function public.add_room_category(uuid,text) from public,anon;
grant execute on function public.host_set_player_admin(uuid,uuid,boolean) to authenticated;
grant execute on function public.host_kick_player(uuid,uuid) to authenticated;
grant execute on function public.host_set_room_categories(uuid,text[]) to authenticated;
grant execute on function public.add_room_category(uuid,text) to authenticated;

do $$ begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='room_categories') then
  alter publication supabase_realtime add table public.room_categories;
 end if;
end $$;
commit;