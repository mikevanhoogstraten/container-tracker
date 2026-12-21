-- Access is granted to the one approved account via private, admin-managed Auth metadata.
-- No email address or account UUID is committed to this repository.
create or replace function public.can_export_cambay_orders()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(public.get_tracker_role() = 'inkoop', false)
     and exists (
       select 1 from auth.users u
       where u.id = auth.uid()
         and u.raw_app_meta_data -> 'tracker_cambay_export' = 'true'::jsonb
     )
$$;

create or replace function public.export_cambay_orders()
returns jsonb
language plpgsql stable security invoker
set search_path = ''
as $$
declare result jsonb;
begin
  if not public.can_export_cambay_orders() then
    raise exception 'Cambay export is not allowed' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'container_number', c.container_number,
      'eta', c.eta,
      'order_number', a.order_number,
      'article_number', a.article_number,
      'description', a.description,
      'quantity', a.quantity
    ) order by c.eta asc nulls last, c.container_number, a.order_number, a.article_number, a.id
  ), '[]'::jsonb) into result
  from public.containers c
  join public.container_suppliers s on s.container_id = c.id
  join public.article_lines a on a.container_supplier_id = s.id
  where c.archived is false
    and c.actual_arrival is null
    and c.tracking_snapshot ->> 'status' = 'IN_TRANSIT'
    and lower(btrim(s.supplier_name)) in ('cambay', 'cambay technopack pvt ltd');

  return result;
end;
$$;

revoke all on function public.can_export_cambay_orders() from public, anon, authenticated;
revoke all on function public.export_cambay_orders() from public, anon, authenticated;
grant execute on function public.can_export_cambay_orders() to authenticated;
grant execute on function public.export_cambay_orders() to authenticated;
