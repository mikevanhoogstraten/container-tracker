-- LOA metadata and private files share the existing Inkoop authorization.
create table public.tracker_loa_documents (
  id uuid primary key default gen_random_uuid(),
  carrier text not null check (char_length(btrim(carrier)) between 1 and 120),
  file_name text not null check (char_length(file_name) between 1 and 180),
  storage_path text not null unique check (storage_path ~ '^signed/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.](pdf|docx)$'),
  expires_on date not null check (expires_on between date '1900-01-01' and date '9999-12-31'),
  created_at timestamptz not null default now()
);
create index tracker_loa_documents_expiry_idx on public.tracker_loa_documents(expires_on,id);
alter table public.tracker_loa_documents enable row level security;
revoke all on public.tracker_loa_documents from public, anon, authenticated;
grant select,insert on public.tracker_loa_documents to authenticated;
create policy tracker_loa_metadata_read on public.tracker_loa_documents
  for select to authenticated using ((select public.is_app_user()));
create policy tracker_loa_metadata_insert on public.tracker_loa_documents
  for insert to authenticated with check (
    (select public.is_app_user()) and exists (
      select 1 from storage.objects o where o.bucket_id='tracker-loa' and o.name=storage_path
    )
  );

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('tracker-loa','tracker-loa',false,15728640,
  array['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document']);

-- Keep the role boundary even if another bucket gains a broader policy later.
create policy tracker_loa_storage_inkoop on storage.objects as restrictive
  for all to authenticated
  using (bucket_id<>'tracker-loa' or (select public.is_app_user()))
  with check (bucket_id<>'tracker-loa' or (select public.is_app_user()));
create policy tracker_loa_storage_no_anon on storage.objects as restrictive
  for all to anon using (bucket_id<>'tracker-loa') with check (bucket_id<>'tracker-loa');
create policy tracker_loa_storage_read on storage.objects
  for select to authenticated using (bucket_id='tracker-loa' and (select public.is_app_user()));
create policy tracker_loa_storage_upload on storage.objects
  for insert to authenticated with check (
    bucket_id='tracker-loa' and (select public.is_app_user())
    and (name='template/algemeen.docx' or name ~ '^signed/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.](pdf|docx)$')
  );
create policy tracker_loa_storage_replace_template on storage.objects
  for update to authenticated
  using (bucket_id='tracker-loa' and (select public.is_app_user()) and name='template/algemeen.docx')
  with check (bucket_id='tracker-loa' and (select public.is_app_user()) and name='template/algemeen.docx');
create policy tracker_loa_storage_remove_unlinked on storage.objects
  for delete to authenticated using (
    bucket_id='tracker-loa' and (select public.is_app_user())
    and name like 'signed/%'
    and not exists (select 1 from public.tracker_loa_documents d where d.storage_path=name)
  );
