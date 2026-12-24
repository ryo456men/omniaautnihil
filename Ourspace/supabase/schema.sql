-- Ourspace initial Supabase schema
-- Apply this in Supabase Dashboard -> SQL Editor.
-- All shared records are scoped to a couple. Row Level Security is enabled.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.couples (
  id uuid primary key default gen_random_uuid(),
  invite_code text not null unique default upper(encode(gen_random_bytes(5), 'hex')),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.couple_members (
  couple_id uuid not null references public.couples(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (couple_id, user_id),
  unique (user_id)
);

create table if not exists public.diary_entries (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  title text not null default '',
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.question_answers (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  question_date date not null default current_date,
  prompt text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  answer text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (couple_id, question_date, user_id)
);

create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  couple_id uuid not null references public.couples(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  caption text not null,
  memory_date date not null,
  image_path text not null,
  created_at timestamptz not null default now()
);

create index if not exists diary_entries_couple_created_idx
  on public.diary_entries (couple_id, created_at desc);
create index if not exists question_answers_couple_date_idx
  on public.question_answers (couple_id, question_date);
create index if not exists memories_couple_date_idx
  on public.memories (couple_id, memory_date desc);

-- Helper used by RLS. SECURITY DEFINER avoids recursive membership policies.
create or replace function public.is_couple_member(target_couple_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.couple_members cm
    where cm.couple_id = target_couple_id
      and cm.user_id = (select auth.uid())
  );
$$;

revoke all on function public.is_couple_member(uuid) from public;
grant execute on function public.is_couple_member(uuid) to authenticated;

-- Creating a couple automatically makes its creator the first member.
create or replace function public.add_couple_creator_as_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.couple_members (couple_id, user_id)
  values (new.id, new.created_by);
  return new;
end;
$$;

drop trigger if exists on_couple_created_add_creator on public.couples;
create trigger on_couple_created_add_creator
after insert on public.couples
for each row execute function public.add_couple_creator_as_member();

-- Joining is done through this function, never by directly inserting membership.
-- A couple can have at most two members, and each account can join only one couple.
create or replace function public.join_couple_by_code(code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_id uuid;
  member_count integer;
  current_user_id uuid := (select auth.uid());
begin
  if current_user_id is null then
    raise exception 'You must be signed in to join a space.';
  end if;

  select c.id into target_id
  from public.couples c
  where c.invite_code = upper(trim(code))
  for update;

  if target_id is null then
    raise exception 'That invite code was not found.';
  end if;

  if exists (
    select 1 from public.couple_members
    where user_id = current_user_id
  ) then
    raise exception 'This account already belongs to a space.';
  end if;

  select count(*) into member_count
  from public.couple_members
  where couple_id = target_id;

  if member_count >= 2 then
    raise exception 'This space is already full.';
  end if;

  insert into public.couple_members (couple_id, user_id)
  values (target_id, current_user_id);

  return target_id;
end;
$$;

revoke all on function public.join_couple_by_code(text) from public;
grant execute on function public.join_couple_by_code(text) to authenticated;

alter table public.profiles enable row level security;
alter table public.couples enable row level security;
alter table public.couple_members enable row level security;
alter table public.diary_entries enable row level security;
alter table public.question_answers enable row level security;
alter table public.memories enable row level security;

-- Profiles: users can manage their own profile; a partner can read it.
drop policy if exists "Profiles are visible to self and partner" on public.profiles;
create policy "Profiles are visible to self and partner"
on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or exists (
    select 1
    from public.couple_members mine
    join public.couple_members theirs on theirs.couple_id = mine.couple_id
    where mine.user_id = (select auth.uid())
      and theirs.user_id = profiles.id
  )
);

drop policy if exists "Users create their own profile" on public.profiles;
create policy "Users create their own profile"
on public.profiles for insert to authenticated
with check (id = (select auth.uid()));

drop policy if exists "Users update their own profile" on public.profiles;
create policy "Users update their own profile"
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

-- Couple records are readable only by their members; creator may create one.
drop policy if exists "Members can view their couple" on public.couples;
create policy "Members can view their couple"
on public.couples for select to authenticated
using (public.is_couple_member(id));

drop policy if exists "Signed-in users can create a couple" on public.couples;
create policy "Signed-in users can create a couple"
on public.couples for insert to authenticated
with check (created_by = (select auth.uid()));

-- Membership is readable by the two members. Mutations go through trusted functions.
drop policy if exists "Members can view couple membership" on public.couple_members;
create policy "Members can view couple membership"
on public.couple_members for select to authenticated
using (public.is_couple_member(couple_id));

-- Shared content: both members can read; only its author can create/edit/delete their own.
drop policy if exists "Members can read diary entries" on public.diary_entries;
create policy "Members can read diary entries"
on public.diary_entries for select to authenticated
using (public.is_couple_member(couple_id));

drop policy if exists "Members can create their own diary entries" on public.diary_entries;
create policy "Members can create their own diary entries"
on public.diary_entries for insert to authenticated
with check (
  author_id = (select auth.uid())
  and public.is_couple_member(couple_id)
);

drop policy if exists "Authors can update their diary entries" on public.diary_entries;
create policy "Authors can update their diary entries"
on public.diary_entries for update to authenticated
using (author_id = (select auth.uid()) and public.is_couple_member(couple_id))
with check (author_id = (select auth.uid()) and public.is_couple_member(couple_id));

drop policy if exists "Authors can delete their diary entries" on public.diary_entries;
create policy "Authors can delete their diary entries"
on public.diary_entries for delete to authenticated
using (author_id = (select auth.uid()) and public.is_couple_member(couple_id));

drop policy if exists "Members can read question answers" on public.question_answers;
create policy "Members can read question answers"
on public.question_answers for select to authenticated
using (public.is_couple_member(couple_id));

drop policy if exists "Users can submit their own answers" on public.question_answers;
create policy "Users can submit their own answers"
on public.question_answers for insert to authenticated
with check (
  user_id = (select auth.uid())
  and public.is_couple_member(couple_id)
);

drop policy if exists "Users can edit their own answers" on public.question_answers;
create policy "Users can edit their own answers"
on public.question_answers for update to authenticated
using (user_id = (select auth.uid()) and public.is_couple_member(couple_id))
with check (user_id = (select auth.uid()) and public.is_couple_member(couple_id));

drop policy if exists "Members can read memories" on public.memories;
create policy "Members can read memories"
on public.memories for select to authenticated
using (public.is_couple_member(couple_id));

drop policy if exists "Members can add their own memories" on public.memories;
create policy "Members can add their own memories"
on public.memories for insert to authenticated
with check (
  author_id = (select auth.uid())
  and public.is_couple_member(couple_id)
);

drop policy if exists "Authors can delete their memories" on public.memories;
create policy "Authors can delete their memories"
on public.memories for delete to authenticated
using (author_id = (select auth.uid()) and public.is_couple_member(couple_id));

-- Grant only the table operations the browser app needs.
grant select, insert, update on public.profiles to authenticated;
grant select, insert on public.couples to authenticated;
grant select on public.couple_members to authenticated;
grant select, insert, update, delete on public.diary_entries to authenticated;
grant select, insert, update on public.question_answers to authenticated;
grant select, insert, delete on public.memories to authenticated;
