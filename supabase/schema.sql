-- =============================================================================
-- Norguard Scalable Social Schema (Supabase Postgres Free Tier)
-- Supports Email Auth, Friends, Friend Requests & Live Game Invites with RLS.
-- Paste this into Supabase SQL Editor -> Run. Safe to re-run (idempotent).
-- =============================================================================

create extension if not exists pgcrypto;

-- 1. Public user profiles (linked 1:1 with Supabase auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  display_name text not null,
  avatar_color text not null default '#1c6e80',
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index if not exists idx_profiles_email_lower on public.profiles (lower(email));

alter table public.profiles enable row level security;

drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

-- Auto-create profile row whenever a new user signs up with email
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  fallback_name text;
begin
  fallback_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    split_part(new.email, '@', 1)
  );
  insert into public.profiles (id, email, display_name)
  values (new.id, lower(new.email), fallback_name)
  on conflict (id) do update
    set email = excluded.email,
        display_name = coalesce(nullif(public.profiles.display_name, ''), excluded.display_name),
        last_seen_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. Friendships (directed request -> accepted / declined / blocked)
create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'blocked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint friendships_no_self check (requester_id <> addressee_id)
);

-- Prevent duplicate pairs regardless of who sent first
create unique index if not exists idx_friendships_pair_unique
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create index if not exists idx_friendships_requester on public.friendships (requester_id);
create index if not exists idx_friendships_addressee on public.friendships (addressee_id);

alter table public.friendships enable row level security;

drop policy if exists "friendships_select_participant" on public.friendships;
create policy "friendships_select_participant"
  on public.friendships for select
  to authenticated
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

drop policy if exists "friendships_insert_requester" on public.friendships;
create policy "friendships_insert_requester"
  on public.friendships for insert
  to authenticated
  with check (auth.uid() = requester_id and status = 'pending');

drop policy if exists "friendships_update_participant" on public.friendships;
create policy "friendships_update_participant"
  on public.friendships for update
  to authenticated
  using (auth.uid() = addressee_id or auth.uid() = requester_id);

drop policy if exists "friendships_delete_participant" on public.friendships;
create policy "friendships_delete_participant"
  on public.friendships for delete
  to authenticated
  using (auth.uid() = requester_id or auth.uid() = addressee_id);

-- 3. Live Game Invites (expiring room invites sent between friends)
create table if not exists public.game_invites (
  id uuid primary key default gen_random_uuid(),
  room_code text not null,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  sender_name text not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '2 hours'),
  constraint game_invites_no_self check (sender_id <> recipient_id)
);

create index if not exists idx_game_invites_recipient
  on public.game_invites (recipient_id, status, expires_at);

create index if not exists idx_game_invites_sender
  on public.game_invites (sender_id, status, expires_at);

alter table public.game_invites enable row level security;

drop policy if exists "invites_select_participant" on public.game_invites;
create policy "invites_select_participant"
  on public.game_invites for select
  to authenticated
  using (auth.uid() = sender_id or auth.uid() = recipient_id);

drop policy if exists "invites_insert_sender" on public.game_invites;
create policy "invites_insert_sender"
  on public.game_invites for insert
  to authenticated
  with check (auth.uid() = sender_id);

drop policy if exists "invites_update_recipient" on public.game_invites;
create policy "invites_update_recipient"
  on public.game_invites for update
  to authenticated
  using (auth.uid() = recipient_id or auth.uid() = sender_id);

drop policy if exists "invites_delete_participant" on public.game_invites;
create policy "invites_delete_participant"
  on public.game_invites for delete
  to authenticated
  using (auth.uid() = sender_id or auth.uid() = recipient_id);

-- Enable Realtime broadcasts on friendships & game_invites (free tier supported)
do $$
begin
  alter publication supabase_realtime add table public.friendships;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.game_invites;
exception when duplicate_object then null;
end $$;
