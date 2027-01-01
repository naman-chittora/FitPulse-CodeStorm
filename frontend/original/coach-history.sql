-- Run once. One versioned document per conversation, independent of training data.
create table public.coach_chats (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 80),
  turns jsonb not null check (jsonb_typeof(turns)='array' and jsonb_array_length(turns) between 1 and 80 and octet_length(turns::text)<=524288),
  revision integer not null default 1 check (revision>0),
  updated_at timestamptz not null default now()
);
create index coach_chats_owner_recent on public.coach_chats (user_id,updated_at desc);
alter table public.coach_chats enable row level security;
revoke all on public.coach_chats from public, anon, authenticated;
grant select, delete on public.coach_chats to authenticated;
grant insert(id, user_id, title, turns), update(title, turns) on public.coach_chats to authenticated;
create policy "Manage my coach conversations" on public.coach_chats for all to authenticated
using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
create function fitpulse_private.touch_chat() returns trigger
language plpgsql set search_path='' as $$
begin
  new.updated_at=now();
  new.revision=old.revision+1;
  return new;
end;
$$;
revoke execute on function fitpulse_private.touch_chat() from public, anon, authenticated;
create trigger coach_chat_revision before update on public.coach_chats
for each row execute function fitpulse_private.touch_chat();
