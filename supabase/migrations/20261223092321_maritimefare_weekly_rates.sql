create table public.maritimefare_weekly_rates (
  origin text not null check (origin in ('CNNGB','CNSHA')),
  destination text not null default 'NLRTM' check (destination='NLRTM'),
  week_start date not null,
  attempted_at timestamptz not null default now(),
  completed_at timestamptz,
  status text not null default 'pending' check(status in ('pending','success','error')),
  http_status integer,
  payload jsonb,
  error_code text,
  primary key(origin,destination,week_start)
);
alter table public.maritimefare_weekly_rates enable row level security;
revoke all on public.maritimefare_weekly_rates from public, anon, authenticated;
grant select on public.maritimefare_weekly_rates to authenticated;
grant select,insert,update on public.maritimefare_weekly_rates to service_role;
create policy maritimefare_inkoop_read on public.maritimefare_weekly_rates for select to authenticated using ((select tracker_private.account_role())='inkoop');
do $$ begin
  if not exists (select 1 from vault.secrets where name='maritimefare_cron_token') then
    perform vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text,'-',''),'maritimefare_cron_token','Dedicated MaritimeFare weekly scheduler credentials');
  end if;
end $$;
create function public.authorize_maritimefare_schedule(p_token text) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(length(p_token)=64 and exists(select 1 from vault.decrypted_secrets s where s.name='maritimefare_cron_token' and extensions.digest(s.decrypted_secret,'sha256')=extensions.digest(p_token,'sha256')),false);
$$;
revoke all on function public.authorize_maritimefare_schedule(text) from public,anon,authenticated;
grant execute on function public.authorize_maritimefare_schedule(text) to service_role;