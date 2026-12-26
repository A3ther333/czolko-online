-- Wklej do Supabase: SQL Editor -> New query -> Run
create table if not exists public.rooms (
 id uuid primary key default gen_random_uuid(),
 code text unique not null,
 host_id uuid not null,
 current_player_id uuid,
 current_word text,
 created_at timestamptz default now()
);
create table if not exists public.players (
 id uuid primary key,
 room_id uuid references public.rooms(id) on delete cascade not null,
 nick text not null,
 score integer not null default 0,
 joined_at timestamptz default now()
);
create table if not exists public.words (
 id uuid primary key default gen_random_uuid(),
 room_id uuid references public.rooms(id) on delete cascade not null,
 word text not null,
 added_by uuid,
 created_at timestamptz default now()
);
alter table public.rooms enable row level security;
alter table public.players enable row level security;
alter table public.words enable row level security;
-- Prosty prototyp dla prywatnych pokoi: dostęp anonimowy. Nie używaj tu prywatnych danych.
create policy "rooms anon access" on public.rooms for all to anon using (true) with check (true);
create policy "players anon access" on public.players for all to anon using (true) with check (true);
create policy "words anon access" on public.words for all to anon using (true) with check (true);
