-- 1. Add fields for editing, voice notes, and guests
alter table public.messages add column if not exists edited_at timestamptz;
alter table public.messages add column if not exists audio_url text;
alter table public.profiles add column if not exists is_guest boolean default false;

-- 2. Voice Notes Storage Bucket
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('voice-notes', 'voice-notes', true, 10485760, array['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg'])
on conflict (id) do nothing;

drop policy if exists "Voice notes read" on storage.objects;
drop policy if exists "Voice notes insert" on storage.objects;
drop policy if exists "Voice notes delete" on storage.objects;
create policy "Voice notes read" on storage.objects for select to public using (bucket_id = 'voice-notes');
create policy "Voice notes insert" on storage.objects for insert to authenticated with check (bucket_id = 'voice-notes');
create policy "Voice notes delete" on storage.objects for delete to authenticated using (bucket_id = 'voice-notes' and (owner = auth.uid() or auth.jwt() ->> 'email' like '%@whatchat.app'));

-- 3. SERVER-SIDE GUEST LIMIT (Crucial)
-- This prevents guests from sending more than 10 messages, even if they bypass the UI.
create or replace function public.check_guest_limit()
returns trigger as $$
declare
  is_guest_user boolean;
  msg_count int;
begin
  select is_guest into is_guest_user from public.profiles where id = new.sender_id;
  if is_guest_user then
    select count(*) into msg_count from public.messages where sender_id = new.sender_id;
    if msg_count >= 10 then
      raise exception 'Guest message limit reached. Please claim your username to continue.';
    end if;
  end if;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists enforce_guest_limit on public.messages;
create trigger enforce_guest_limit
  before insert on public.messages
  for each row execute function public.check_guest_limit();

-- 4. AUTO-CLEANUP CRON JOB (Optional but recommended)
-- Run this if you have pg_cron enabled in Supabase Extensions.
-- It deletes unclaimed guest accounts and their messages after 48 hours.
-- select cron.schedule('cleanup-guests', '0 * * * *', $$
--   delete from public.profiles where is_guest = true and created_at < now() - interval '48 hours';
-- $$);