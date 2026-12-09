-- Expose only carrier display metadata in the existing representative projection.
create or replace function tracker_private.representative_page(after_id uuid, page_size integer) returns jsonb
language sql stable security definer set search_path = ''
as $$
  with page as (
    select c.id,c.container_number,c.vessel,c.eta,c.archived,c.actual_arrival,
           c.unloading_date,c.unloading_planned,c.tracking_snapshot,c.carrier_override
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
    'carrier_override',case when c.carrier_override ~ '^(SCAC:)?[A-Z0-9]{2,12}$' then c.carrier_override end,
    'tracking_snapshot',jsonb_build_object('pod',c.tracking_snapshot->>'pod','status',c.tracking_snapshot->>'status',
      'vessel',c.tracking_snapshot->>'vessel',
      'carrier_code',case when c.tracking_snapshot->>'carrier_code' ~ '^[A-Za-z0-9]{2,8}$' then c.tracking_snapshot->>'carrier_code' end,
      'carrier',nullif(left(btrim(c.tracking_snapshot->>'carrier'),100),'')),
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
