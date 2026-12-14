begin;
-- Same approved-reader gate as get_confirmed_eta_checks. No shipment
-- references or private fields leave the base relation.
create function public.get_one_schedule_eta_checks()
returns table(container_id uuid, attempted_at timestamptz, eta date)
language sql stable security definer set search_path = ''
as $$
  select c.id, (c.schedule_eta->>'checked_at')::timestamptz, c.eta
  from public.containers c
  where (select tracker_private.account_role()) in ('inkoop','vertegenwoordiger')
    and not c.archived and c.actual_arrival is null and c.eta is not null
    and (c.tracking_snapshot->>'status') is distinct from 'DELIVERED'
    and c.schedule_eta @> '{"source":"Tracking One · vaarschema","promoted":true,"carrier_code":"ONEY","port_code":"NLRTM"}'::jsonb
    and c.eta::text = c.schedule_eta->>'eta'
    and upper(regexp_replace(btrim(coalesce(nullif(c.vessel,''), c.tracking_snapshot->>'vessel','')), '[[:space:]]+', ' ', 'g'))
        = c.schedule_eta->>'vessel'
    and coalesce(nullif(upper(btrim(c.discharge_port_code)),''),nullif(upper(btrim(c.tracking_snapshot->>'pod_code')),''),'NLRTM') = 'NLRTM'
    and upper(btrim(coalesce(c.voyage_number,''))) = c.schedule_eta->>'input_voyage'
    and (c.schedule_eta->>'checked_at') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T.*Z$'
    and pg_catalog.pg_input_is_valid(c.schedule_eta->>'checked_at','timestamp with time zone');
$$;
revoke all on function public.get_one_schedule_eta_checks() from public, anon, authenticated;
grant execute on function public.get_one_schedule_eta_checks() to authenticated;
commit;
