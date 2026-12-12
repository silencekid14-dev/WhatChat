/* WhatChat™ · Copyright © 2026 Lyan Angelus. All rights reserved.
   Licensed under the Ars License v1.1 (see LICENSE.md). Copying, redistribution,
   public hosting, AI training and commercial use are prohibited without
   written permission. WhatChat is a trademark of Lyan Angelus. */

-- WhatChat AI: private chat history + memory notes, and the announcement.
-- Run AFTER search_stars_updates.sql. Safe to re-run.
-- Deploy the ai-chat Edge Function and add GEMINI_API_KEY BEFORE running this,
-- because the last part tells every user that WhatChat AI is ready.

-- ========== 1) CHAT HISTORY (one private conversation per person) ==========
create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('user', 'model')),
  content text not null check (length(content) between 1 and 8000),
  created_at timestamptz not null default now()
);
create index if not exists ai_messages_user_time_idx on public.ai_messages (user_id, created_at);

-- ========== 2) MEMORY NOTES (what WhatChat AI remembers about older chats) ==========
create table if not exists public.ai_memory (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  summary text not null default '',
  summarized_until timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.ai_messages enable row level security;
alter table public.ai_memory enable row level security;

-- You can read only your own conversation. Nobody can write from the app:
-- only the Edge Function (service role) saves messages, so history cannot be forged.
drop policy if exists "ai messages read own" on public.ai_messages;
create policy "ai messages read own" on public.ai_messages for select to authenticated
  using (user_id = auth.uid());
-- ai_memory has no policy at all: the app never reads or writes it directly.

revoke insert, update, delete on public.ai_messages from anon, authenticated;
revoke all on public.ai_messages from anon;
revoke all on public.ai_memory from anon, authenticated;

-- ========== 3) "FORGET EVERYTHING" ==========
create or replace function public.clear_ai_memory()
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  delete from ai_messages where user_id = auth.uid();
  delete from ai_memory where user_id = auth.uid();
end $$;
revoke all on function public.clear_ai_memory() from public, anon;
grant execute on function public.clear_ai_memory() to authenticated;

-- ========== 4) ANNOUNCEMENT IN "WhatChat Updates" (a slug can only be posted once) ==========
insert into public.app_updates (slug, body) values
('whatchat-ai', $b$Hey! Meet **WhatChat AI** 🤖💚

You will find it right under this chat. Ask it anything: questions, ideas, homework help, a friendly chat, or a message you want to polish. It replies in your language and remembers what you talked about, so you can pick up where you left off.

A few things to know:
• It is an AI, so it can make mistakes. Please double-check important things.
• Your messages to it are sent to Google Gemini to write the replies. Please do not share passwords or private secrets.
• Tap the 🧹 button in its chat any time and it will forget everything.

Say hi and see what it can do! 💚$b$)
on conflict (slug) do nothing;

notify pgrst, 'reload schema';
