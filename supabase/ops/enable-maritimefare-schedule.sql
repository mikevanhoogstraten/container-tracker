select cron.schedule('maritimefare-weekly-amsterdam','0 6,7,8 * * 1', $job$
select net.http_post(
 url:='https://fahweguxaaixrfqclstk.supabase.co/functions/v1/maritimefare-weekly',
 headers:=jsonb_build_object('Content-Type','application/json','x-maritimefare-cron-token',(select decrypted_secret from vault.decrypted_secrets where name='maritimefare_cron_token')),
 body:=jsonb_build_object('origin',r.origin),
 timeout_milliseconds:=45000
)
from (values ('CNNGB'),('CNSHA'),('CNTJN'),('CNXMN')) r(origin)
where extract(hour from now() at time zone 'Europe/Amsterdam')=8
and not exists (select 1 from public.maritimefare_weekly_rates w where w.origin=r.origin and w.destination='NLRTM' and w.week_start=date_trunc('week',now() at time zone 'Europe/Amsterdam')::date);
$job$);