-- WhatChat database setup. Paste ALL of this into Supabase > SQL Editor > Run.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (username = lower(username) and username ~ '^[a-z0-9_]{3,20}$'),
  created_at timestamptz default now()
);
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  name text,
  is_group boolean default false,
  created_by uuid references public.profiles(id),
  created_at timestamptz default now(),
  check (is_group = false or name is not null)
);
create table public.room_members (
  room_id uuid references public.rooms(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  joined_at timestamptz default now(),
  primary key (room_id, user_id)
);
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references public.rooms(id) on delete cascade,
  sender_id uuid references public.profiles(id),
  sender_username text not null,
  content text not null check (length(trim(content)) > 0),
  created_at timestamptz default now()
);
create index messages_room_time on public.messages(room_id, created_at);
-- extra: chat requests (needed for "send request, other person accepts")
create table public.requests (
  id uuid primary key default gen_random_uuid(),
  from_id uuid references public.profiles(id) on delete cascade,
  to_id uuid references public.profiles(id) on delete cascade,
  status text default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz default now(),
  check (from_id <> to_id)
);
-- extra: emoji reactions
create table public.reactions (
  message_id uuid references public.messages(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  emoji text not null,
  primary key (message_id, user_id, emoji)
);
alter table public.reactions replica identity full;

-- Helper (security definer avoids RLS recursion)
create function public.is_member(r uuid) returns boolean
language sql security definer stable set search_path = public as
$$ select exists (select 1 from room_members where room_id = r and user_id = auth.uid()) $$;

-- Auto-create profile on sign up (username travels in user metadata)
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, username) values (new.id, lower(new.raw_user_meta_data->>'username'));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Stamp the real sender name (can't be faked)
create function public.stamp_sender() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.sender_id := auth.uid();
  select username into new.sender_username from profiles where id = auth.uid();
  return new;
end $$;
create trigger messages_stamp before insert on public.messages
  for each row execute function public.stamp_sender();

-- Accept a request -> creates the private 1-on-1 room
create function public.accept_request(rid uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare r requests; room uuid;
begin
  select * into r from requests where id = rid and to_id = auth.uid() and status = 'pending';
  if not found then raise exception 'Request not found'; end if;
  insert into rooms (is_group, created_by) values (false, r.from_id) returning id into room;
  insert into room_members (room_id, user_id) values (room, r.from_id), (room, r.to_id);
  update requests set status = 'accepted' where id = rid;
  return room;
end $$;

-- Create a group; every @username must exist
create function public.create_group(gname text, usernames text[]) returns uuid
language plpgsql security definer set search_path = public as $$
declare room uuid; u text; uid uuid;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if gname is null or length(trim(gname)) = 0 then raise exception 'Group name required'; end if;
  insert into rooms (name, is_group, created_by) values (trim(gname), true, auth.uid()) returning id into room;
  insert into room_members (room_id, user_id) values (room, auth.uid());
  foreach u in array usernames loop
    select id into uid from profiles where username = lower(u);
    if uid is null then raise exception 'User @% not found', u; end if;
    insert into room_members (room_id, user_id) values (room, uid) on conflict do nothing;
  end loop;
  return room;
end $$;

-- Row Level Security
alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.messages enable row level security;
alter table public.requests enable row level security;
alter table public.reactions enable row level security;

create policy "profiles readable" on public.profiles for select to authenticated using (true);
create policy "rooms for members" on public.rooms for select to authenticated using (public.is_member(id));
create policy "members see co-members" on public.room_members for select to authenticated using (public.is_member(room_id));
create policy "members read messages" on public.messages for select to authenticated using (public.is_member(room_id));
create policy "members send messages" on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and public.is_member(room_id));
create policy "see own requests" on public.requests for select to authenticated using (auth.uid() in (from_id, to_id));
create policy "send requests" on public.requests for insert to authenticated with check (from_id = auth.uid());
create policy "answer requests" on public.requests for update to authenticated using (to_id = auth.uid());
create policy "read reactions" on public.reactions for select to authenticated
  using (public.is_member((select room_id from public.messages where id = message_id)));
create policy "add reactions" on public.reactions for insert to authenticated
  with check (user_id = auth.uid() and public.is_member((select room_id from public.messages where id = message_id)));
create policy "remove own reactions" on public.reactions for delete to authenticated using (user_id = auth.uid());

-- Realtime
alter publication supabase_realtime add table public.messages, public.room_members, public.requests, public.reactions;
