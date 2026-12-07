begin;
create table tracker_private.latest_safecube_ais (
  container_id uuid not null references public.containers(id) on delete cascade,
  signature text not null check (signature ~ '^[0-9a-f]{64}$'),
  observed_at timestamptz not null,
  checked_at timestamptz not null,
  "position" jsonb not null,
  primary key (container_id, signature)
);
create index latest_safecube_ais_observed on tracker_private.latest_safecube_ais(observed_at);
alter table tracker_private.latest_safecube_ais enable row level security;
revoke all on tracker_private.latest_safecube_ais from public, anon, authenticated;
grant usage on schema tracker_private to service_role;
grant select,insert,update,delete on tracker_private.latest_safecube_ais to service_role;

create function public.sync_latest_safecube_ais(p_rows jsonb,p_checked_at timestamptz)
returns table(container_id uuid,signature text,"position" jsonb)
language plpgsql security invoker set search_path = ''
as $$
begin
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows)>15
     or p_checked_at is null or p_checked_at not between now()-interval '3 minutes' and now()+interval '1 minute' then
    return;
  end if;

  delete from tracker_private.latest_safecube_ais as a
  using jsonb_to_recordset(p_rows) as r(id uuid,signature text,action text)
  where r.action='forget' and a.container_id=r.id and a.signature=r.signature and a.checked_at<=p_checked_at;

  insert into tracker_private.latest_safecube_ais as a (container_id,signature,observed_at,checked_at,"position")
  select r.id,r.signature,(r."position"->>'observedAt')::timestamptz,p_checked_at,r."position"
  from jsonb_to_recordset(p_rows) as r(id uuid,signature text,action text,"position" jsonb)
  join public.containers c on c.id=r.id
  where r.action='save' and not c.archived and c.actual_arrival is null
    and c.tracking_snapshot->>'status'='IN_TRANSIT'
    and (r."position"->>'observedAt')::timestamptz between now()-interval '72 hours' and now()+interval '5 minutes'
  on conflict on constraint latest_safecube_ais_pkey do update
    set observed_at=excluded.observed_at, checked_at=greatest(a.checked_at,excluded.checked_at), "position"=excluded."position"
    where excluded.observed_at>=a.observed_at and excluded.checked_at>=a.checked_at;

  return query select a.container_id,a.signature,a."position"
  from tracker_private.latest_safecube_ais a
  join jsonb_to_recordset(p_rows) as r(id uuid,signature text,action text)
    on a.container_id=r.id and a.signature=r.signature and r.action in ('save','read')
  join public.containers c on c.id=a.container_id
  where not c.archived and c.actual_arrival is null and c.tracking_snapshot->>'status'='IN_TRANSIT'
    and a.observed_at>=now()-interval '72 hours';
end;
$$;
revoke all on function public.sync_latest_safecube_ais(jsonb,timestamptz) from public, anon, authenticated;
grant execute on function public.sync_latest_safecube_ais(jsonb,timestamptz) to service_role;

-- Only cleans the database. It never makes a provider request.
select cron.schedule('tracker-expire-latest-ais','*/15 * * * *',$job$
 delete from tracker_private.latest_safecube_ais a
 where a.observed_at < now()-interval '72 hours'
   or exists (select 1 from public.containers c where c.id=a.container_id
       and (c.archived or c.actual_arrival is not null or c.tracking_snapshot->>'status' is distinct from 'IN_TRANSIT'));
$job$);
commit;
