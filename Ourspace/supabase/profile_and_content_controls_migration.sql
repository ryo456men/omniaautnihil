-- Ourspace profile photos and content editing/deletion permissions.
-- Apply once in Supabase Dashboard -> SQL Editor after app_features_migration.sql.

alter table public.profiles
  add column if not exists avatar_path text;

-- Private profile photo storage. Paths are: <user UUID>/<random filename>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ourspace-avatars',
  'ourspace-avatars',
  false,
  3145728,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 3145728,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Couple members can view profile photos" on storage.objects;
create policy "Couple members can view profile photos"
on storage.objects for select to authenticated
using (
  bucket_id = 'ourspace-avatars'
  and cardinality(storage.foldername(name)) = 1
  and exists (
    select 1
    from public.couple_members owner_members
    where owner_members.user_id::text = (storage.foldername(name))[1]
      and public.is_couple_member(owner_members.couple_id)
  )
);

drop policy if exists "Users can upload their own profile photos" on storage.objects;
create policy "Users can upload their own profile photos"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'ourspace-avatars'
  and cardinality(storage.foldername(name)) = 1
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Users can delete their own profile photos" on storage.objects;
create policy "Users can delete their own profile photos"
on storage.objects for delete to authenticated
using (
  bucket_id = 'ourspace-avatars'
  and cardinality(storage.foldername(name)) = 1
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

-- Authors may edit their own memory captions and dates.
drop policy if exists "Authors can update their memories" on public.memories;
create policy "Authors can update their memories"
on public.memories for update to authenticated
using (author_id = (select auth.uid()) and public.is_couple_member(couple_id))
with check (author_id = (select auth.uid()) and public.is_couple_member(couple_id));

-- Users may remove their own daily answer.
drop policy if exists "Users can delete their own answers" on public.question_answers;
create policy "Users can delete their own answers"
on public.question_answers for delete to authenticated
using (user_id = (select auth.uid()) and public.is_couple_member(couple_id));

grant update on public.memories to authenticated;
grant delete on public.question_answers to authenticated;


-- Allow a signed-in user to delete only their own account.
-- Transfer couple ownership first so deleting the creator does not cascade-delete
-- the partner's shared space. The caller's own authored rows still cascade away.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  partner_user_id uuid;
begin
  if current_user_id is null then
    raise exception 'You must be signed in to delete your account.';
  end if;

  select cm.user_id into partner_user_id
  from public.couple_members cm
  where cm.couple_id = (
    select mine.couple_id
    from public.couple_members mine
    where mine.user_id = current_user_id
    limit 1
  )
  and cm.user_id <> current_user_id
  limit 1;

  if partner_user_id is not null then
    update public.couples
    set created_by = partner_user_id
    where created_by = current_user_id;
  end if;

  delete from auth.users where id = current_user_id;
  if not found then
    raise exception 'The account could not be found.';
  end if;
end;
$$;

revoke all on function public.delete_my_account() from public;
grant execute on function public.delete_my_account() to authenticated;
