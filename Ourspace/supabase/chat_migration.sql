-- Ourspace private couple chat. Run in Supabase Dashboard -> SQL Editor.
create table if not exists public.chat_messages (
 id uuid primary key default gen_random_uuid(),
 couple_id uuid not null references public.couples(id) on delete cascade,
 sender_id uuid not null references auth.users(id) on delete cascade,
 body text not null check (char_length(btrim(body)) between 1 and 2000),
 created_at timestamptz not null default now()
);
create index if not exists chat_messages_couple_created_idx on public.chat_messages(couple_id,created_at asc);
alter table public.chat_messages enable row level security;
drop policy if exists "Couple members can read chat messages" on public.chat_messages;
create policy "Couple members can read chat messages" on public.chat_messages for select to authenticated using (public.is_couple_member(couple_id));
drop policy if exists "Members can send chat messages as themselves" on public.chat_messages;
create policy "Members can send chat messages as themselves" on public.chat_messages for insert to authenticated with check (sender_id=(select auth.uid()) and public.is_couple_member(couple_id));
grant select,insert on public.chat_messages to authenticated;
do $$
begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='chat_messages') then
  alter publication supabase_realtime add table public.chat_messages;
 end if;
end;
$$;