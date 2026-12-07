begin;
create table public.representative_quotes (
 id smallint primary key check (id > 0),
 quote text not null check (length(btrim(quote)) > 0),
 author text not null check (length(btrim(author)) > 0)
);
alter table public.representative_quotes enable row level security;
revoke all on public.representative_quotes from public, anon, authenticated;
grant select on public.representative_quotes to authenticated;
grant select, insert, update, delete on public.representative_quotes to service_role;
create policy tracker_quotes_read on public.representative_quotes for select to authenticated
 using ((select tracker_private.account_role()) in ('inkoop','vertegenwoordiger'));
commit;
