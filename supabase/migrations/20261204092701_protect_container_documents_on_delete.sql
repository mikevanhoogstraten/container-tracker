begin;
-- Keep sensitive attachments intact rather than leaving them in an orphaned
-- folder or silently deleting them through a container action.
create function tracker_private.protect_container_documents_on_delete() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (
    select 1 from storage.objects d
    where d.bucket_id = 'container-documenten'
      and pg_catalog.strpos(d.name,'/') > 0
      and pg_catalog.lower(pg_catalog.split_part(d.name,'/',1)) = old.id::text
  ) then
    raise exception using errcode = 'P0001', message = 'tracker_container_has_documents';
  end if;
  return old;
end;
$$;
revoke all on function tracker_private.protect_container_documents_on_delete() from public, anon, authenticated;
create trigger protect_container_documents_on_delete
before delete on public.containers
for each row execute function tracker_private.protect_container_documents_on_delete();

-- Require the parent row to exist during a normal document upload. The
-- key-share lock serializes attachment creation with container deletion:
-- if DELETE wins, the upload cannot leave a new metadata row orphaned.
create function tracker_private.lock_tracker_document_parent(object_name text) returns boolean
language plpgsql volatile security invoker set search_path = ''
as $$
declare parent_id text := pg_catalog.split_part(object_name,'/',1);
begin
  if not public.is_app_user()
    or pg_catalog.strpos(object_name,'/') = 0
    or parent_id <> pg_catalog.lower(parent_id)
    or parent_id !~* '^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$'
  then return false; end if;
  perform 1 from public.containers c where c.id = parent_id::uuid for key share;
  return found;
end;
$$;
revoke all on function tracker_private.lock_tracker_document_parent(text) from public, anon, authenticated;
grant execute on function tracker_private.lock_tracker_document_parent(text) to authenticated;
create policy "Container upload vereist bestaande container" on storage.objects
  as restrictive for insert to authenticated
  with check (case when bucket_id = 'container-documenten'
    then tracker_private.lock_tracker_document_parent(name)
    else true end);
commit;
