-- Ourspace app-features migration.
-- Apply after schema.sql in Supabase SQL Editor.
-- Safe to re-run; does not expose service-role credentials.

-- Couple creation is handled by this narrow SECURITY DEFINER function.
-- The explicit membership check prevents one account creating multiple spaces.
create or replace function public.create_couple_for_current_user()
returns table (couple_id uuid, invite_code text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
begin
  if current_user_id is null then
    raise exception 'You must be signed in to create a space.';
  end if;

  if exists (
    select 1
    from public.couple_members
    where user_id = current_user_id
  ) then
    raise exception 'This account already belongs to a space.';
  end if;

  return query
    insert into public.couples as created (created_by)
    values (current_user_id)
    returning created.id, created.invite_code;
end;
$$;

revoke all on function public.create_couple_for_current_user() from public;
grant execute on function public.create_couple_for_current_user() to authenticated;

-- Clients must use the validated RPC, not direct table inserts.
drop policy if exists "Signed-in users can create a couple" on public.couples;
revoke insert on public.couples from authenticated;

-- Private memory image bucket. Object paths are:
-- <couple UUID>/<uploader UUID>/<random filename>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ourspace-memories',
  'ourspace-memories',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = excluded.allowed_mime_types;

-- Couple members may view objects in their couple folder.
drop policy if exists "Couple members can view memory images" on storage.objects;
create policy "Couple members can view memory images"
on storage.objects for select to authenticated
using (
  bucket_id = 'ourspace-memories'
  and cardinality(storage.foldername(name)) = 2
  and case
    when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then public.is_couple_member(((storage.foldername(name))[1])::uuid)
    else false
  end
);

-- Uploads must be inside the caller's own user folder and their couple folder.
drop policy if exists "Members can upload their own memory images" on storage.objects;
create policy "Members can upload their own memory images"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'ourspace-memories'
  and cardinality(storage.foldername(name)) = 2
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and case
    when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then public.is_couple_member(((storage.foldername(name))[1])::uuid)
    else false
  end
);

-- A member can delete only their own uploaded object.
drop policy if exists "Authors can delete their own memory images" on storage.objects;
create policy "Authors can delete their own memory images"
on storage.objects for delete to authenticated
using (
  bucket_id = 'ourspace-memories'
  and cardinality(storage.foldername(name)) = 2
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and case
    when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then public.is_couple_member(((storage.foldername(name))[1])::uuid)
    else false
  end
);

-- Enable Realtime for the dashboard tables, without duplicate publication entries.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'question_answers'
  ) then
    alter publication supabase_realtime add table public.question_answers;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'memories'
  ) then
    alter publication supabase_realtime add table public.memories;
  end if;
end;
$$;
