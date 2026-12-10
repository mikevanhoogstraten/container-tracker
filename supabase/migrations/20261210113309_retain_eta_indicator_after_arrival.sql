-- An arrival confirmation is not a new ETA. Retain the stored ETA and use
-- the provider snapshot timestamp for the arrival indicator.
create or replace function public.get_confirmed_eta_checks()
returns table(container_id uuid, attempted_at timestamptz, eta date)
language sql stable security definer set search_path = ''
as $$
  with checks as (
    select c.id, c.eta,
      case
        when c.tracking_snapshot->>'status' = 'DELIVERED'
          and (c.tracking_snapshot->>'retrieved_at') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T.*Z$'
          and pg_catalog.pg_input_is_valid(c.tracking_snapshot->>'retrieved_at','timestamp with time zone')
        then (c.tracking_snapshot->>'retrieved_at')::timestamptz
        when (c.tracking_snapshot->>'status') is distinct from 'DELIVERED'
          and r.outcome = 'saved' and c.eta::text = c.tracking_snapshot->>'eta'
        then r.attempted_at
      end as confirmed_at
    from public.containers c
    left join public.safecube_manual_requests r on r.container_id = c.id
    where (select tracker_private.account_role()) in ('inkoop','vertegenwoordiger')
      and not c.archived and c.eta is not null
  )
  select id, confirmed_at, eta from checks where confirmed_at is not null;
$$;
