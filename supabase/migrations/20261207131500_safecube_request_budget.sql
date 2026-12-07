-- All three Edge functions share a single Safecube key and one admission clock.
-- Keep it separate from ship/shipment data; no API key or identifiers are stored.
create table tracker_private.safecube_request_budget (
  singleton boolean primary key default true check (singleton),
  next_slot_at timestamptz not null default '-infinity'::timestamptz
);
insert into tracker_private.safecube_request_budget default values;
alter table tracker_private.safecube_request_budget enable row level security;
revoke all on tracker_private.safecube_request_budget from public, anon, authenticated, service_role;

create function public.safecube_request_slot(p_cooldown boolean default false)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  slot_at timestamptz;
  current_at timestamptz;
begin
  select b.next_slot_at into strict slot_at
    from tracker_private.safecube_request_budget b where b.singleton for update;
  current_at := pg_catalog.clock_timestamp();

  if p_cooldown is true then
    -- Safecube returns no Retry-After. A full window plus margin also pauses other workers.
    update tracker_private.safecube_request_budget
      set next_slot_at=greatest(slot_at,current_at+interval '11 seconds') where singleton;
    return 11000;
  elsif slot_at > current_at then
    -- Waiting callers do not reserve future slots; an abandoned request cannot block others.
    return least(11000,ceil(extract(epoch from (slot_at-current_at))*1000)::integer);
  end if;

  -- Eight grants per ten seconds, below the documented limit of ten.
  update tracker_private.safecube_request_budget
    set next_slot_at=current_at+interval '1250 milliseconds' where singleton;
  return 0;
end;
$$;
revoke all on function public.safecube_request_slot(boolean) from public, anon, authenticated;
grant execute on function public.safecube_request_slot(boolean) to service_role;
