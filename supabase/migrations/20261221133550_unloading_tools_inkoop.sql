-- The unloading workflow is available to active Inkoop accounts, not to representatives.
create or replace function public.tracker_unloading_mail_recipients()
returns text[]
language plpgsql stable security definer
set search_path = ''
as $$
declare recipients text[];
begin
 if not coalesce(public.get_tracker_role()='inkoop',false)
    or not exists(select 1 from auth.users u where u.id=auth.uid()
      and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now())) then
  raise exception 'Unloading mail requires an active Inkoop account' using errcode='42501';
 end if;
 select coalesce(array_agg(email order by email),array[]::text[]) into recipients
 from (
   select distinct lower(btrim(u.email)) as email
   from auth.users u
   join public.app_users x on x.user_id=u.id
   where x.tracker_role='vertegenwoordiger'
     and u.deleted_at is null and u.email_confirmed_at is not null
     and (u.banned_until is null or u.banned_until<=now())
     and nullif(btrim(u.email),'') is not null
 ) allowed;
 return recipients;
end $$;

revoke all on function public.tracker_unloading_mail_recipients() from public, anon, authenticated;
grant execute on function public.tracker_unloading_mail_recipients() to authenticated;
