-- WhatChat: SQL for the newer features (profiles, avatars, unread counts, push, typing/online).
-- Run AFTER schema.sql. Safe to re-run.

-- 1) Profile fields + unread tracking
alter table public.profiles
  add column if not exists avatar_url text,
  add column if not exists bio text check (bio is null or length(bio) <= 50),
  add column if not exists last_seen timestamptz,
  add column if not exists timezone text;
alter table public.room_members add column if not exists last_read_at timestamptz default now();

-- 2) Users may edit only their own row, and only these columns
drop policy if exists "update own profile" on public.profiles;
create policy "update own profile" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
revoke update on public.profiles from anon, authenticated;
grant update (username, avatar_url, bio, last_seen, timezone) on public.profiles to authenticated;

drop policy if exists "update own membership" on public.room_members;
create policy "update own membership" on public.room_members for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke update on public.room_members from anon, authenticated;
grant update (last_read_at) on public.room_members to authenticated;

-- 3) Unread counts per room
create or replace function public.get_unread_counts()
returns table(room_id uuid, unread_count bigint)
language sql security definer stable set search_path = public as $$
  select m.room_id, count(*)
  from messages m
  join room_members rm on rm.room_id = m.room_id and rm.user_id = auth.uid()
  where m.sender_id <> auth.uid() and m.created_at > coalesce(rm.last_read_at, 'epoch')
  group by m.room_id
$$;

-- 4) Push subscriptions
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  endpoint text unique not null,
  p256dh text not null,
  auth text not null,
  created_at timestamptz default now()
);
alter table public.push_subscriptions enable row level security;
drop policy if exists "own push subs" on public.push_subscriptions;
create policy "own push subs" on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 4b) Save this device's push subscription (also moves it if another account used this browser before)
create or replace function public.save_push_sub(p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  insert into push_subscriptions (user_id, endpoint, p256dh, auth)
  values (v_uid, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = v_uid, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;

-- 5) Avatar storage (public read, 50 MB images, each user writes only to their own folder)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 52428800, array['image/png','image/jpeg','image/webp','image/gif'])
on conflict (id) do update set file_size_limit = 52428800,
  allowed_mime_types = array['image/png','image/jpeg','image/webp','image/gif'];
drop policy if exists "avatars read" on storage.objects;
drop policy if exists "avatars insert own" on storage.objects;
drop policy if exists "avatars delete own" on storage.objects;
create policy "avatars read" on storage.objects for select to authenticated using (bucket_id = 'avatars');
create policy "avatars insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "avatars delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- 6) Realtime for profile changes. FULL identity lets the app see the old values,
--    so the 2-minute "last seen" heartbeat does not trigger reloads for everyone.
alter table public.profiles replica identity full;
do $$ begin
  alter publication supabase_realtime add table public.profiles;
exception when duplicate_object then null; end $$;
