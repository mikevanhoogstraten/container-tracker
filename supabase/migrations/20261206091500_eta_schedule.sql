-- Enable the cron job separately, after the authenticated no-lookup probe.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'container_eta_cron_token') then
    perform vault.create_secret(
      replace(pg_catalog.gen_random_uuid()::text || pg_catalog.gen_random_uuid()::text, '-', ''),
      'container_eta_cron_token', 'Dedicated Container Tracker ETA scheduler credential'
    );
  end if;
end $$;

create function public.authorize_eta_schedule(p_token text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(length(p_token) = 64 and exists (
    select 1 from vault.decrypted_secrets s
    where s.name = 'container_eta_cron_token'
      and extensions.digest(s.decrypted_secret, 'sha256') = extensions.digest(p_token, 'sha256')
  ), false);
$$;
revoke all on function public.authorize_eta_schedule(text) from public, anon, authenticated;
grant execute on function public.authorize_eta_schedule(text) to service_role;

-- Expose only successful checks that still confirm the displayed arrival date.
create function public.get_confirmed_eta_checks() returns table(container_id uuid, attempted_at timestamptz, eta date)
language sql stable security definer set search_path = ''
as $$
  select c.id, r.attempted_at, c.eta
  from public.containers c join public.safecube_manual_requests r on r.container_id = c.id
  where (select tracker_private.account_role()) in ('inkoop','vertegenwoordiger')
    and not c.archived and c.actual_arrival is null
    and r.outcome = 'saved' and c.eta::text = c.tracking_snapshot->>'eta';
$$;
revoke all on function public.get_confirmed_eta_checks() from public, anon, authenticated;
grant execute on function public.get_confirmed_eta_checks() to authenticated;

create schema if not exists tracker_jobs;
revoke all on schema tracker_jobs from public, anon, authenticated;

create table tracker_jobs.eta_windows (slot timestamp primary key);
create table tracker_jobs.eta_queue (
  container_id uuid primary key references public.containers(id) on delete cascade,
  queued_at timestamptz not null default now()
);
revoke all on tracker_jobs.eta_windows, tracker_jobs.eta_queue from public, anon, authenticated;

create function tracker_jobs.run_eta_schedule() returns integer
language plpgsql set search_path = ''
as $$
declare
  local_time timestamp := statement_timestamp() at time zone 'Europe/Amsterdam';
  request_headers jsonb;
  queued integer;
begin
  if not pg_catalog.pg_try_advisory_xact_lock(724406071400) then return 0; end if;
  if extract(hour from local_time) in (7,14) then
    -- First scheduler tick in the local hour, once even if a tick is retried.
    insert into tracker_jobs.eta_windows(slot)
      values (date_trunc('hour', local_time)) on conflict do nothing;
    if found then
      delete from tracker_jobs.eta_windows where slot < local_time - interval '7 days';
      insert into tracker_jobs.eta_queue(container_id)
      select c.id from public.containers c
      where not c.archived and c.actual_arrival is null
        and upper(trim(c.container_number)) ~ '^[A-Z]{4}[0-9]{7}$'
        and (c.tracking_snapshot->>'status') is distinct from 'DELIVERED'
      on conflict (container_id) do nothing;
    end if;
  end if;
  delete from tracker_jobs.eta_queue where queued_at < now() - interval '6 hours';
  if not exists (select 1 from tracker_jobs.eta_queue) then return 0; end if;
  select jsonb_build_object('Content-Type','application/json','x-eta-cron-token',s.decrypted_secret)
  into strict request_headers from vault.decrypted_secrets s where s.name = 'container_eta_cron_token';
  -- Up to 3 containers per minute x 3 possible identifiers; Safecube's
  -- published limit is 10 requests/10 seconds per key, including manual checks.
  with batch as (
    delete from tracker_jobs.eta_queue where container_id in (
      select container_id from tracker_jobs.eta_queue order by queued_at, container_id limit 3
    ) returning container_id
  )
  select count(*) into queued from (
    select net.http_post(
      url := 'https://fahweguxaaixrfqclstk.supabase.co/functions/v1/scheduled-eta',
      headers := request_headers,
      body := jsonb_build_object('action','scheduled_eta','containerId',b.container_id),
      timeout_milliseconds := 70000
    )
    from batch b
  ) dispatch;
  return queued;
end;
$$;
revoke all on function tracker_jobs.run_eta_schedule() from public, anon, authenticated;
