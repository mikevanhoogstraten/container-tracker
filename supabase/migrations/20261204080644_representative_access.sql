begin;
-- Approved accounts keep their existing purchasing access. Newly approved accounts
-- are representatives by default unless an administrator explicitly assigns Inkoop.
alter table public.app_users add column tracker_role text not null default 'inkoop'
  check (tracker_role in ('inkoop','vertegenwoordiger'));
alter table public.app_users alter column tracker_role set default 'vertegenwoordiger';

create schema tracker_private;
revoke all on schema tracker_private from public, anon, authenticated;
grant usage on schema tracker_private to authenticated;

create function tracker_private.account_role() returns text
language sql stable security definer set search_path = ''
as $$
  select a.tracker_role from public.app_users a where a.user_id = (select auth.uid())
$$;
revoke all on function tracker_private.account_role() from public, anon, authenticated;
grant execute on function tracker_private.account_role() to authenticated;

create function public.get_tracker_role() returns text
language sql stable security invoker set search_path = ''
as $$ select tracker_private.account_role() $$;
revoke all on function public.get_tracker_role() from public, anon, authenticated;
grant execute on function public.get_tracker_role() to authenticated;

-- Existing policies and ETA functions used this gate before account roles existed.
-- Keep it fail-closed for ALL legacy write/read paths, including old frontend bundles.
create or replace function public.is_app_user() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.app_users a
    where a.user_id = (select auth.uid()) and a.tracker_role = 'inkoop')
$$;
revoke all on function public.is_app_user() from public, anon, authenticated;
grant execute on function public.is_app_user() to authenticated;

-- Defense in depth: no future permissive Storage policy can reopen this bucket to reps.
create policy "Container documenten alleen inkoop"
on storage.objects as restrictive for all to authenticated
using (bucket_id <> 'container-documenten' or (select public.is_app_user()))
with check (bucket_id <> 'container-documenten' or (select public.is_app_user()));

create table public.article_unloading_instructions (
  article_line_id uuid primary key references public.article_lines(id) on delete cascade,
  instructions text not null
);
alter table public.article_unloading_instructions enable row level security;
revoke all on table public.article_unloading_instructions from public, anon, authenticated;
grant select on table public.article_unloading_instructions to authenticated;
grant insert (article_line_id, instructions), update (instructions)
  on table public.article_unloading_instructions to authenticated;
create policy tracker_notes_read on public.article_unloading_instructions for select to authenticated
  using ((select tracker_private.account_role()) is not null);
create policy tracker_notes_insert on public.article_unloading_instructions for insert to authenticated
  with check ((select tracker_private.account_role()) is not null);
create policy tracker_notes_update on public.article_unloading_instructions for update to authenticated
  using ((select tracker_private.account_role()) is not null)
  with check ((select tracker_private.account_role()) is not null);

create function public.save_unloading_instructions(article_line_id uuid, instructions text) returns void
language sql volatile security invoker set search_path = ''
as $$
  insert into public.article_unloading_instructions (article_line_id, instructions) values ($1,$2)
  on conflict on constraint article_unloading_instructions_pkey
  do update set instructions = excluded.instructions
$$;
revoke all on function public.save_unloading_instructions(uuid,text) from public, anon, authenticated;
grant execute on function public.save_unloading_instructions(uuid,text) to authenticated;

-- The representative read model intentionally has no BL, supplier/payment data,
-- order number, raw tracking snapshot, or documents. The client cannot request extra columns.
create function tracker_private.representative_page(after_id uuid, page_size integer) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with page as (
    select c.id,c.container_number,c.vessel,c.eta,c.archived,c.actual_arrival,
           c.unloading_date,c.unloading_planned,c.tracking_snapshot
    from public.containers c
    where (select tracker_private.account_role()) = 'vertegenwoordiger'
      and ($1 is null or c.id > $1)
    order by c.id
    limit least(greatest(coalesce($2,150),1),200)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',c.id,'container_number',c.container_number,'vessel',c.vessel,'eta',c.eta,
    'archived',c.archived,'actual_arrival',c.actual_arrival,'unloading_date',c.unloading_date,
    'unloading_planned',c.unloading_planned,
    'tracking_snapshot',jsonb_build_object('pod',c.tracking_snapshot->>'pod','status',c.tracking_snapshot->>'status',
      'vessel',c.tracking_snapshot->>'vessel'),
    'container_suppliers',coalesce((
      select jsonb_agg(jsonb_build_object('article_lines',(
        select coalesce(jsonb_agg(jsonb_build_object(
          'id',a.id,'article_number',a.article_number,'description',a.description,'quantity',a.quantity,
          'unloading_instructions',coalesce(n.instructions,'')) order by a.id),'[]'::jsonb)
        from public.article_lines a
        left join public.article_unloading_instructions n on n.article_line_id = a.id
        where a.container_supplier_id = s.id
      )) order by s.id) from public.container_suppliers s where s.container_id = c.id
    ),'[]'::jsonb)
  ) order by c.id),'[]'::jsonb) from page c
$$;
revoke all on function tracker_private.representative_page(uuid,integer) from public, anon, authenticated;
grant execute on function tracker_private.representative_page(uuid,integer) to authenticated;

create function public.get_representative_containers(after_id uuid default null, page_size integer default 150) returns jsonb
language sql stable security invoker set search_path = ''
as $$ select tracker_private.representative_page($1,$2) $$;
revoke all on function public.get_representative_containers(uuid,integer) from public, anon, authenticated;
grant execute on function public.get_representative_containers(uuid,integer) to authenticated;
commit;
