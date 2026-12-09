-- The archive is a purchasing-only surface. Client navigation is not an access boundary.
create or replace function tracker_private.representative_page(after_id uuid, page_size integer) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with page as (
    select c.id,c.container_number,c.vessel,c.eta,c.archived,c.actual_arrival,
           c.unloading_date,c.unloading_planned,c.tracking_snapshot
    from public.containers c
    where (select tracker_private.account_role()) = 'vertegenwoordiger'
      and not c.archived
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

-- The protected lookup keeps active article membership verifiable without granting
-- representatives direct reads of the purchasing tables.
create function tracker_private.can_access_unloading_instruction(p_article_line_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select case (select tracker_private.account_role())
    when 'inkoop' then true
    when 'vertegenwoordiger' then exists (
      select 1 from public.article_lines a
      join public.container_suppliers s on s.id=a.container_supplier_id
      join public.containers c on c.id=s.container_id
      where a.id=p_article_line_id and not c.archived
    )
    else false
  end
$$;
revoke all on function tracker_private.can_access_unloading_instruction(uuid) from public, anon, authenticated;
grant execute on function tracker_private.can_access_unloading_instruction(uuid) to authenticated;
create policy tracker_notes_active_scope on public.article_unloading_instructions as restrictive
for all to authenticated
using (tracker_private.can_access_unloading_instruction(article_line_id))
with check (tracker_private.can_access_unloading_instruction(article_line_id));
